/**
 * The figures of the hardware probe as budget rows (M0 plan 4.9, 5.1): read from the machine's
 * profile, not measured again. They are recorded without a limit; the reference run compares them
 * with the committed baseline. The derating factor needs the cloud profiles (`--cloud`), the figures
 * of the sustained run a full probe; without them their rows are left out, and a reference gate then
 * fails on them.
 */
import type { HardwareProfile } from '@miltiadis/domain';
import { PROBE_LOOPS } from '@miltiadis/sim/probe-loops';
import { derate, type OpsPerRun } from '../probe-report.ts';
import type { MeasureContext, MeasuredCase } from '../registry.ts';

type Figure = readonly [
  id: string,
  unit: string,
  of: (profile: HardwareProfile) => number | undefined,
];

const sustained = (profile: HardwareProfile) =>
  profile.sustained.status === 'done' ? profile.sustained : undefined;

const FIGURES: readonly Figure[] = [
  ['probe.buffer.single-bytes', 'bytes', (p) => p.buffers.maxSingleSharedBytes],
  ['probe.buffer.total-bytes', 'bytes', (p) => p.buffers.maxTotalSharedBytes],
  ['probe.buffer.wasm-pages', 'pages', (p) => p.buffers.maxWasmSharedPages],
  ['probe.ranged-read.sequential', 'MB/s', (p) => p.rangedRead.sequentialMbPerS],
  ['probe.ranged-read.64k-p50', 'ms', (p) => p.rangedRead.range64kP50Ms],
  ['probe.ranged-read.64k-p95', 'ms', (p) => p.rangedRead.range64kP95Ms],
  ['probe.workers.knee', 'workers', (p) => p.workers.knee],
  ['probe.loops.sight-line', 'ns', (p) => p.kernelLoops.sightLineNsPerStep],
  ['probe.loops.astar', 'ns', (p) => p.kernelLoops.astarNsPerExpansion],
  ['probe.loops.threefry', 'ns', (p) => p.kernelLoops.threefryNsPerBlock],
  ['probe.loops.record-encode', 'ns', (p) => p.kernelLoops.recordEncodeNsPerRecord],
  ['probe.sustained.per-worker', 'rounds/s', (p) => sustained(p)?.perWorkerLastMinuteOpsPerS],
  ['probe.sustained.single', 'rounds/s', (p) => sustained(p)?.singleSustainedOpsPerS],
];
const DERATING = 'probe.derating';

const row = (budgetId: string, value: number, unit: string) => ({
  budgetId,
  value,
  unit,
  samples: 1,
  processRuns: 1,
  checksum: null,
  counters: {},
});

function figures({ profile, cloud, note }: MeasureContext) {
  if (profile === null) {
    throw new Error(
      'bench: no hardware profile; run the probe in the application, or name one with --profile',
    );
  }
  const rows = FIGURES.flatMap(([id, unit, of]) => {
    const value = of(profile);
    return value === undefined ? [] : [row(id, value, unit)];
  });
  // SAFETY: the record of the loops has the loop ids as its keys.
  const ops = Object.fromEntries(
    Object.entries(PROBE_LOOPS).map(([id, create]) => [id, create().opsPerRun]),
  ) as OpsPerRun;
  const { factor, missing } = derate(profile, cloud, ops);
  if (factor === null) note(`${DERATING} left out: ${missing}`);
  else rows.push(row(DERATING, factor, 'ratio'));
  return rows;
}

export const probeCase: MeasuredCase = {
  kind: 'measured',
  id: 'probe',
  budgetIds: [...FIGURES.map(([id]) => id), DERATING],
  runtime: 'electron-renderer',
  kernelSet: 'none',
  processes: 1,
  measure: (context) => Promise.resolve(figures(context)),
};
