/**
 * The two calibration numbers of a benchmark process (M0 plan 4.8; R2 PERF-MSR-02).
 *
 * @remarks
 * Owns: timing the arithmetic loop and the memory walk, 200 ms each after a 50 ms warm-up.
 * Does not own: the loops (`CALIBRATION_LOOPS` of `@miltiadis/sim/probe-loops`).
 * Runs in: Node 24 and 26 only.
 */
import type { BenchResult } from '@miltiadis/domain';
import { CALIBRATION_LOOPS, type ProbeLoop } from '@miltiadis/sim/probe-loops';

const WARM_UP_MS = 50;
const MEASURE_MS = 200;

/** Runs the loop for at least `ms` and returns the nanoseconds of one operation. */
function time(loop: ProbeLoop, ms: number): number {
  const started = performance.now();
  let runs = 0;
  let elapsed: number;
  do {
    if (loop.run() !== loop.expected) throw new Error('bench: a calibration loop computed wrong');
    runs += 1;
    elapsed = performance.now() - started;
  } while (elapsed < ms);
  return (elapsed * 1e6) / (runs * loop.opsPerRun);
}

function nsPerOp(loop: ProbeLoop): number {
  time(loop, WARM_UP_MS);
  return time(loop, MEASURE_MS);
}

/** Takes about half a second and 64 MiB. */
export function calibrate(): BenchResult['calibration'] {
  return {
    arithmeticNsPerOp: nsPerOp(CALIBRATION_LOOPS.arithmetic()),
    memoryWalkNsPerOp: nsPerOp(CALIBRATION_LOOPS.memoryWalk()),
  };
}
