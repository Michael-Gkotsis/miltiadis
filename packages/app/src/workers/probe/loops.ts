/**
 * The timing of the probe loops: calibration, one kernel loop, and the sustained run (M0 plan 4.8, 4.9).
 *
 * @remarks
 * Owns: warm-up, the clock and the check of every run's checksum.
 * Does not own: the loops and their mix (`@miltiadis/sim/probe-loops`), how many workers run or whether
 * the machine is on mains power (the window).
 * Runs in: Web Worker. It blocks its worker for as long as it measures; aborting the request ends it.
 */
import { InvariantError, type HardwareProfile } from '@miltiadis/domain';
import {
  CALIBRATION_LOOPS,
  PROBE_LOOPS,
  SUSTAINED_ROUND,
  type ProbeLoop,
  type ProbeLoopId,
} from '@miltiadis/sim/probe-loops';

const CALIBRATION_MS = 200;
const CALIBRATION_WARM_UP_MS = 50;

/** Runs `loop` once; a wrong checksum means that the machine or the engine computed wrongly. */
function runChecked(loop: ProbeLoop): void {
  if (loop.run() !== loop.expected) throw new InvariantError('probe.checksum');
}

/** Runs `loop` for `warmUpMs`, then for `ms`; returns nanoseconds per operation in the second part. */
function timeLoop(loop: ProbeLoop, ms: number, warmUpMs: number): number {
  const warm = performance.now() + warmUpMs;
  while (performance.now() < warm) runChecked(loop);
  const started = performance.now();
  let now = started;
  let runs = 0;
  while (now - started < ms) {
    runChecked(loop);
    runs += 1;
    now = performance.now();
  }
  return ((now - started) * 1e6) / (runs * loop.opsPerRun);
}

/** The two figures that scale one machine's times to another's. */
export function calibrate(): HardwareProfile['calibration'] {
  const time = (loop: ProbeLoop): number => timeLoop(loop, CALIBRATION_MS, CALIBRATION_WARM_UP_MS);
  return {
    arithmeticNsPerOp: time(CALIBRATION_LOOPS.arithmetic()),
    memoryWalkNsPerOp: time(CALIBRATION_LOOPS.memoryWalk()),
  };
}

/** Nanoseconds per operation of one kernel loop. */
export function timeKernelLoop(id: ProbeLoopId, ms: number, warmUpMs: number): number {
  return timeLoop(PROBE_LOOPS[id](), ms, warmUpMs);
}

/**
 * Runs the four loops in rounds for `windows` windows of `windowMs`; returns the rounds per second of
 * each. A window ends with the round that passes its end, and is divided by its true length.
 */
export function runSustained(windows: number, windowMs: number): number[] {
  const mix = Object.entries(PROBE_LOOPS).map(([id, create]) => ({
    loop: create(),
    // SAFETY: the two records have the same keys.
    runs: SUSTAINED_ROUND[id as ProbeLoopId],
  }));
  const rates: number[] = [];
  const started = performance.now();
  let from = started;
  for (let window = 1; window <= windows; window += 1) {
    const end = started + window * windowMs;
    let rounds = 0;
    let now = from;
    do {
      for (const { loop, runs } of mix) for (let run = 0; run < runs; run += 1) runChecked(loop);
      rounds += 1;
      now = performance.now();
    } while (now < end);
    rates.push((rounds * 1000) / (now - from));
    from = now;
  }
  return rates;
}
