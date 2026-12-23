/**
 * The window's part of a hardware probe: the measurements in the order of the dialog's list
 * (M0 plan 2.7, 4.9).
 *
 * @remarks
 * Owns: the order of the steps, the workers each one starts and ends, cancelling, and handing the
 * window's part to main, which answers with the profile.
 * Does not own: the measurements in a worker (`../../../../workers/`), the WebGPU probe of a start
 * (`shared/gpu-probe`), the profile, the marker of an attempt or the power figures (main), or the state
 * a person sees (`../model/`).
 * Runs in: Electron renderer. Loaded with the dialog, not with the shell.
 *
 * Cancel: before the sustained run everything stops and nothing is kept; during it the profile is
 * finished with `not-run` `cancelled`.
 */
import { InvariantError, type HardwareProfile } from '@miltiadis/domain';
import type { Api } from '@/shared/api/index.ts';
import type { GpuCheck } from '@/shared/gpu-probe/index.ts';
import { readGraphicsFacts } from '@/shared/graphics/index.ts';
import { ask, startProbeWorker, withProbeWorker, type OnFault } from '@/shared/kernels/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { PROBE_SEED } from '../../../../ipc-contract/probe-pattern.ts';
import type { RendererProbePart } from '../../../../ipc-contract/probe.ts';
import type { Diagnostics } from '../model/diagnostics-store.ts';
import type { NotRun, ProbeMode, ProbeResults, ProbeStep } from '../model/probe-state.ts';
import { framePercentiles, kneeOf, sustainedFigures } from './figures.ts';
import { measureFrames } from './measure-frames.ts';

/** The most workers of the scaling curve (M0 plan 5.2). */
const MAX_SCALING_WORKERS = 8;
const SCALING_STEP_MS = 500;
const SCALING_WARM_UP_MS = 500;
const LOOP_WARM_UP_MS = 500;
const LOOP_MS: Readonly<Record<ProbeMode, number>> = { full: 3000, quick: 2000 };
const SUSTAINED_WORKERS = 3;
/** The memory that the worker's `reserve` asks for. */
const RESERVE_BYTES = 1024 ** 3;
const WINDOW_MS = 10_000;
/** 300 s, then 60 s for the one worker alone (M0 plan 4.9). */
const WINDOWS = 30;
const SINGLE_WINDOWS = 6;

/** What a probe runs with. */
export interface ProbeDeps {
  readonly probe: Api['probe'];
  readonly map: Pick<MapAdapter, 'panBy'>;
  readonly gpu: Pick<GpuCheck, 'ensure'>;
  readonly diagnostics: Pick<Diagnostics, 'nextRun' | 'send'>;
  readonly onError: (source: string, error: unknown) => void;
  readonly onFault: OnFault;
}

/** What one run hands to its steps. */
interface Run {
  readonly mode: ProbeMode;
  readonly deps: ProbeDeps;
  /** Aborted by a cancel before the sustained run. */
  readonly stop: AbortSignal;
  /** Shows the step as running; throws when the run was cancelled. */
  readonly step: (step: ProbeStep) => void;
  readonly measured: (results: Partial<ProbeResults>) => void;
}

async function isolation({
  deps,
  stop,
  step,
  measured,
}: Run): Promise<HardwareProfile['isolation']> {
  step('isolation');
  const reply = await withProbeWorker(deps.onFault, (worker) =>
    ask(worker, { kind: 'isolation' }, { signal: stop }),
  );
  const part = { window: self.crossOriginIsolated, worker: reply.crossOriginIsolated };
  measured({ isolation: part.window && part.worker });
  return part;
}

/** The reserved memory of main's commit question, then the ceilings, each in a worker of its own. */
async function buffers(
  { deps, stop, step, measured }: Run,
  capBytes: number,
): Promise<RendererProbePart['buffers']> {
  step('buffers');
  // Main leaves its marker before the worker goes on to the attempt.
  const onStep = async (label: string): Promise<void> => {
    const sampled = await deps.probe.sample(label);
    if (!sampled.ok) throw new InvariantError(sampled.error.code);
  };
  const options = { signal: stop, onStep };
  try {
    // First, because the ceilings leave gigabytes that the system takes back at a time of its own: freed
    // between main's two readings, they hide the reservation. The cap holds for it too: above it lies
    // less free memory, or an attempt that ended a process.
    if (capBytes >= RESERVE_BYTES) {
      await withProbeWorker(deps.onFault, (worker) => ask(worker, { kind: 'reserve' }, options));
    }
    const { part } = await withProbeWorker(deps.onFault, (worker) =>
      ask(worker, { kind: 'buffers', capBytes }, options),
    );
    measured({ buffers: part.maxTotalSharedBytes });
    return part;
  } finally {
    // No attempt is open any more, however this ended: a marker left now would read as a crash.
    await deps.probe.sample('clear');
  }
}

async function scaling({ deps, stop, step, measured }: Run): Promise<RendererProbePart['workers']> {
  step('scaling');
  const count = Math.max(1, Math.min(navigator.hardwareConcurrency, MAX_SCALING_WORKERS));
  const workers = Array.from({ length: count }, () => startProbeWorker(deps.onFault));
  try {
    const options = { signal: stop };
    // Untimed: every worker has started and its code is compiled before the first one is timed.
    await Promise.all(
      workers.map((worker) =>
        ask(worker, { kind: 'scaling-step', ms: SCALING_WARM_UP_MS }, options),
      ),
    );
    const curve: HardwareProfile['workers']['scaling'] = [];
    let alone = 0;
    for (let n = 1; n <= count; n += 1) {
      const replies = await Promise.all(
        workers
          .slice(0, n)
          .map((worker) => ask(worker, { kind: 'scaling-step', ms: SCALING_STEP_MS }, options)),
      );
      const blocks = replies.reduce((sum, reply) => sum + reply.blocks, 0);
      if (n === 1) alone = blocks;
      curve.push({ workers: n, throughputRatio: Math.round((blocks / alone) * 100) / 100 });
    }
    const knee = kneeOf(curve);
    measured({ scaling: knee });
    return { scaling: curve, knee };
  } finally {
    for (const worker of workers) worker.close();
  }
}

async function rangedRead(
  { deps, stop, step, measured }: Run,
  file: { readonly probeUrl: string; readonly fileBytes: number },
): Promise<RendererProbePart['rangedRead']> {
  step('ranged-read');
  const url = new URL(file.probeUrl, `${location.origin}/`).href;
  const { part } = await withProbeWorker(deps.onFault, (worker) =>
    ask(
      worker,
      { kind: 'ranged-read', url, fileBytes: file.fileBytes, seed: PROBE_SEED },
      { signal: stop },
    ),
  );
  measured({ 'ranged-read': part.range64kP95Ms });
  return part;
}

async function graphics({
  deps,
  stop,
  step,
  measured,
}: Run): Promise<Pick<RendererProbePart, 'graphics' | 'webgpu' | 'frame'>> {
  step('graphics');
  const facts = readGraphicsFacts();
  // The answer of this start: there as a rule, and asked for now when the idle time has not come yet.
  const webgpu = await deps.gpu.ensure();
  const frame = framePercentiles(await measureFrames(deps.map, stop));
  measured({ graphics: facts.class });
  return { graphics: facts, webgpu, frame };
}

async function loops({
  mode,
  deps,
  stop,
  step,
  measured,
}: Run): Promise<Pick<RendererProbePart, 'calibration' | 'kernelLoops'>> {
  step('loops');
  measured({ loops: 0 });
  return withProbeWorker(deps.onFault, async (worker) => {
    const options = { signal: stop };
    const { part: calibration } = await ask(worker, { kind: 'calibration' }, options);
    let done = 0;
    const time = async (loop: 'sightLine' | 'astar' | 'threefry' | 'recordEncode') => {
      const { nsPerOp } = await ask(
        worker,
        { kind: 'loop', loop, ms: LOOP_MS[mode], warmUpMs: LOOP_WARM_UP_MS },
        options,
      );
      done += 1;
      measured({ loops: done });
      return nsPerOp;
    };
    const kernelLoops = {
      sightLineNsPerStep: await time('sightLine'),
      astarNsPerExpansion: await time('astar'),
      threefryNsPerBlock: await time('threefry'),
      recordEncodeNsPerRecord: await time('recordEncode'),
    };
    return { calibration, kernelLoops };
  });
}

/** Three workers for 300 s, then one alone for 60 s. */
async function measureSustained(
  { deps, step, measured }: Run,
  signal: AbortSignal,
): Promise<HardwareProfile['sustained']> {
  const options = { signal };
  step('sustained');
  const workers = Array.from({ length: SUSTAINED_WORKERS }, () => startProbeWorker(deps.onFault));
  let together: readonly (readonly number[])[];
  try {
    const request = { kind: 'sustained', windows: WINDOWS, windowMs: WINDOW_MS } as const;
    const replies = await Promise.all(workers.map((worker) => ask(worker, request, options)));
    together = replies.map((reply) => reply.roundsPerS);
  } finally {
    for (const worker of workers) worker.close();
  }
  measured({ sustained: 'done' });
  step('single');
  const { roundsPerS } = await withProbeWorker(deps.onFault, (worker) =>
    ask(worker, { kind: 'sustained', windows: SINGLE_WINDOWS, windowMs: WINDOW_MS }, options),
  );
  const figures = sustainedFigures(together, roundsPerS);
  measured({ single: figures.singleSustainedOpsPerS });
  return { status: 'done', workers: 3, seconds: 300, ...figures };
}

const notRun = ({ measured }: Run, reason: NotRun): HardwareProfile['sustained'] => {
  measured({ sustained: reason, single: reason });
  return { status: 'not-run', reason };
};

/** The sustained entry of the profile, run, skipped or cancelled. */
async function sustained(
  run: Run,
  onBattery: boolean,
  cancelled: AbortSignal,
): Promise<HardwareProfile['sustained']> {
  if (run.mode === 'quick') return notRun(run, 'quick-mode');
  if (onBattery) return notRun(run, 'on-battery');
  try {
    return await measureSustained(run, cancelled);
  } catch (error) {
    if (!cancelled.aborted) throw error;
    return notRun(run, 'cancelled');
  }
}

/** The results that the finished profile says of the sustained run: main may have set it aside. */
function sustainedResults({ sustained: entry }: HardwareProfile): Partial<ProbeResults> {
  if (entry.status === 'done') return { sustained: 'done', single: entry.singleSustainedOpsPerS };
  return { sustained: entry.reason, single: entry.reason };
}

/**
 * Starts a probe and returns at once; what happens is sent to the store, with the cancel of this run.
 * A failure ends it as `failed` and is given to `onError`.
 */
export function startProbe(mode: ProbeMode, deps: ProbeDeps): void {
  const { probe, diagnostics, onError } = deps;
  const run = diagnostics.nextRun();
  const stop = new AbortController();
  const stopSustained = new AbortController();
  let phase: 'measuring' | 'sustained' | 'finishing' = 'measuring';
  const cancel = (): void => {
    if (phase === 'finishing') return;
    diagnostics.send({ kind: 'stopping', run });
    if (phase === 'sustained') stopSustained.abort();
    else stop.abort();
  };
  const context: Run = {
    mode,
    deps,
    stop: stop.signal,
    step: (step) => {
      stop.signal.throwIfAborted();
      diagnostics.send({ kind: 'step', run, step, atMs: performance.now() });
    },
    measured: (results) => {
      diagnostics.send({ kind: 'measured', run, results });
    },
  };

  const measure = async (): Promise<void> => {
    const begun = await probe.begin();
    if (!begun.ok) throw new InvariantError(begun.error.code);
    const { probeUrl, fileBytes, capBytes, utilityPart } = begun.value;
    diagnostics.send({ kind: 'power', run, onBattery: utilityPart.onBattery });
    const measuredParts = {
      isolation: await isolation(context),
      buffers: await buffers(context, capBytes),
      workers: await scaling(context),
      rangedRead: await rangedRead(context, { probeUrl, fileBytes }),
      ...(await graphics(context)),
      ...(await loops(context)),
    };
    stop.signal.throwIfAborted();
    phase = 'sustained';
    const sustainedPart = await sustained(context, utilityPart.onBattery, stopSustained.signal);
    phase = 'finishing';
    diagnostics.send({ kind: 'stopping', run });
    const finished = await probe.finish({ ...measuredParts, sustained: sustainedPart });
    if (!finished.ok) throw new InvariantError(finished.error.code);
    diagnostics.send({
      kind: 'finished',
      run,
      results: sustainedResults(finished.value),
      onBattery: finished.value.power.onBatteryAtEnd,
    });
  };

  diagnostics.send({ kind: 'started', run, mode, atMs: performance.now(), cancel });
  measure().catch(async (error: unknown) => {
    // A cancel rejects what was open. It is reported once everything has stopped, so that main's
    // marker is cleared after the last call of this run and no other run starts in between.
    if (stop.signal.aborted) {
      await probe.sample('clear');
      diagnostics.send({ kind: 'cancelled', run });
      return;
    }
    onError('hardware-probe', error);
    diagnostics.send({ kind: 'failed', run });
  });
}
