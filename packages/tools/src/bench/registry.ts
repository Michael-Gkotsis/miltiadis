/**
 * The benchmark registry: every case, in one list (M0 plan 5.5; STD-PAT-07).
 *
 * @remarks
 * Owns: the shapes of a case and the list of them.
 * Does not own: the budgets (`budgets.json`), running a case (`harness.ts`) or judging it
 * (`gate.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * INVARIANT: every id in a case's `budgetIds` is in `budgets.json`; the harness refuses to run
 * otherwise, and the gate fails a budget that no case measures.
 *
 * Pattern: Registry (STD-PAT-07): order and content are visible here, and nothing registers itself.
 */
import type { BenchResult, HardwareProfile } from '@miltiadis/domain';
import { attachCase } from './cases/attach.bench.ts';
import { entryChunkCase, kernelBytesCase } from './cases/bundle.bench.ts';
import { hashCases } from './cases/hash.bench.ts';
import { counterCases } from './cases/kernel-counters.bench.ts';
import { launchCase } from './cases/launch.bench.ts';
import { geoCases } from './cases/geo.bench.ts';
import { cacheCases } from './cases/cache.bench.ts';
import { appCounterCase, dragCase, packOpenCase, panZoomCase } from './cases/m1-app.bench.ts';
import { profileDragCase, viewshedRunningCase } from './cases/m2-app.bench.ts';
import { framesCase, ipcCase } from './cases/pages.bench.ts';
import { probeCase } from './cases/probe.bench.ts';
import { r1000Case } from './cases/r1000.bench.ts';
import { losCases } from './cases/los.bench.ts';
import { serviceCounterCases, serviceTimedCase } from './cases/service.bench.ts';
import { sheetImportCase } from './cases/sheets-app.bench.ts';
import { slopeCases } from './cases/slope.bench.ts';
import { terrainCounterCases } from './cases/terrain-counters.bench.ts';
import { tileCases } from './cases/tile.bench.ts';
import { viewshedCases } from './cases/viewshed.bench.ts';

type Row = BenchResult['results'][number];
/** What one process says of one budget; the harness adds the number of processes. */
export type Measurement = Omit<Row, 'processRuns'> & { readonly processRuns?: number };

interface Common {
  /** The name that a child process is started with. */
  readonly id: string;
  /** Every id is a budget of `budgets.json`. */
  readonly budgetIds: readonly string[];
  readonly runtime: BenchResult['runtime']['name'];
  readonly kernelSet: BenchResult['kernelSet'];
}

/** A node case with a body that the harness runs itself. */
interface BodyCase<State> extends Common {
  /** The unit of the value, as the budget has it. */
  readonly unit: string;
  /** Builds inputs from an integer seed. Runs once per process, outside the timed region. */
  setup(seed: number): Promise<State>;
  /** The timed body. Returns a value of the output, so that no part can be optimised away. */
  run(state: State): number;
  /** The output of the last run as a SHA-256. */
  checksum?(state: State): string;
  /** What `checksum` must give in every process, or `null` for a case without one. */
  readonly expectedChecksum: string | null;
}

/** Timed with tinybench, one case per child process, 5 processes (M0 plan 4.8). */
export interface TimedCase<State = unknown> extends BodyCase<State> {
  readonly kind: 'timed';
  /** The measured value from the median latency of one run, in the unit of the budget. */
  toValue(latencyMs: number): number;
}

/** Run once; the one counter is the value (PERF-MSR-03). */
export interface CounterCase<State = unknown> extends BodyCase<State> {
  readonly kind: 'counter';
  /** Exact counters read after the run. */
  counters(state: State): Readonly<Record<string, number>>;
}

/** What a case that measures by itself is given. */
export interface MeasureContext {
  readonly root: string;
  /** True for `--ref`. */
  readonly isReference: boolean;
  /** The machine's hardware profile, when one is there. */
  readonly profile: HardwareProfile | null;
  /** Quick profiles of the cloud VM, for the derating factor. */
  readonly cloud: readonly HardwareProfile[];
  /** A line for the output beside the results. */
  readonly note: (line: string) => void;
  /** Records something that went wrong without stopping the run: the run then ends as failed. */
  readonly fail: (what: string) => void;
  /** The folder of the terrain pack named by `--pack`; null runs the fixture pack. */
  readonly pack: string | null;
}

/** A case that measures by itself: a size, a launch of the application, a file. */
export interface MeasuredCase extends Common {
  readonly kind: 'measured';
  /** 5: the harness runs `measure` in 5 child processes and takes the median. */
  readonly processes: 1 | 5;
  measure(context: MeasureContext): Promise<readonly Measurement[]>;
}

export type AnyCase = TimedCase | CounterCase | MeasuredCase;

/** Every case, in the order they run. */
export function allCases(): readonly AnyCase[] {
  return [
    entryChunkCase,
    kernelBytesCase,
    ...counterCases,
    ...terrainCounterCases,
    ...serviceCounterCases,
    appCounterCase,
    ...hashCases,
    ...geoCases,
    ...tileCases,
    ...losCases,
    ...viewshedCases,
    ...slopeCases,
    ...cacheCases,
    serviceTimedCase,
    attachCase,
    launchCase,
    ipcCase,
    framesCase,
    panZoomCase,
    packOpenCase,
    dragCase,
    profileDragCase,
    viewshedRunningCase,
    sheetImportCase,
    r1000Case,
    probeCase,
  ];
}
