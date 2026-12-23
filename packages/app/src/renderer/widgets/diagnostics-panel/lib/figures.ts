/**
 * The figures of the hardware probe that follow from what it timed (M0 plan 4.9).
 *
 * @remarks
 * Owns: the knee of the worker scaling, the percentiles of the frame intervals and the three figures
 * of the sustained run.
 * Does not own: the timing (the probe worker, `measure-frames.ts`) or the derating factor
 * (`@miltiadis/tools`, `probe:report`).
 * Runs in: Electron renderer. No DOM.
 */
import type { HardwareProfile } from '@miltiadis/domain';
import { percentile } from '../../../../ipc-contract/probe-pattern.ts';

/** What one more worker has to gain to count: half of a worker's work. */
const KNEE_GAIN = 0.5;
/** The first window of minutes 4 to 5: windows of 10 s, counted from 0. */
const LAST_MINUTE = 24;

/** The largest number of workers whose ratio gained at least 0.5 over one fewer; 1 when none did. */
export function kneeOf(scaling: HardwareProfile['workers']['scaling']): number {
  let knee = 1;
  for (let i = 1; i < scaling.length; i += 1) {
    const at = scaling[i];
    const before = scaling[i - 1];
    if (at === undefined || before === undefined) break;
    if (at.throughputRatio - before.throughputRatio >= KNEE_GAIN) knee = at.workers;
  }
  return knee;
}

/** The percentiles of the frame intervals, by the nearest-rank rule, to a hundredth of a millisecond. */
export function framePercentiles(intervalsMs: Float32Array): HardwareProfile['frame'] {
  const sorted = Array.from(intervalsMs).sort((a, b) => a - b);
  const at = (p: number): number => Math.round(percentile(sorted, p) * 100) / 100;
  return { emptyMapP50Ms: at(0.5), emptyMapP95Ms: at(0.95), emptyMapP99Ms: at(0.99) };
}

const mean = (values: readonly number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);

/** What a finished sustained run records besides its status. */
export interface SustainedFigures {
  readonly windowOpsPerS: number[];
  readonly perWorkerLastMinuteOpsPerS: number;
  readonly singleSustainedOpsPerS: number;
}

/**
 * `workers` holds, per worker, its rounds per second in each of the 30 windows; `single` those of the
 * one worker that ran alone afterwards.
 */
export function sustainedFigures(
  workers: readonly (readonly number[])[],
  single: readonly number[],
): SustainedFigures {
  const windowOpsPerS = (workers[0] ?? []).map((_, window) =>
    workers.reduce((sum, rates) => sum + (rates[window] ?? 0), 0),
  );
  return {
    windowOpsPerS,
    perWorkerLastMinuteOpsPerS: mean(windowOpsPerS.slice(LAST_MINUTE)) / workers.length,
    singleSustainedOpsPerS: mean(single),
  };
}
