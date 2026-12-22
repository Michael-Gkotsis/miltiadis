/**
 * Sub-path `@miltiadis/sim/probe-loops`: the loops that the hardware probe times on a machine: four
 * with the shape of a kernel (M0 plan 4.9; review S1) and two for calibration (4.8).
 *
 * @remarks
 * Owns: the public surface of the sub-path and `SUSTAINED_ROUND`, the mix of the sustained run.
 * Does not own: the timing (the probe worker; an engine reads no clock) or the derating factor
 * (`@miltiadis/tools`, `probe:report`).
 * Runs in: Web Worker, Node. No DOM, no Node imports.
 *
 * These are measurements with the inner-loop shape of later kernels, not kernels: those of M2, M5 and M8
 * replace them.
 *
 * @see docs/plans/M00-foundations.md section 4.9
 *
 * @packageDocumentation
 */
import { createAstar } from './astar.ts';
import { createArithmetic, createMemoryWalk } from './calibration.ts';
import type { CalibrationLoopId, ProbeLoop, ProbeLoopId } from './loop.ts';
import { createRecordEncode } from './record-encode.ts';
import { createSightLine } from './sight-line.ts';
import { createThreefry } from './threefry.ts';

export type { CalibrationLoopId, ProbeLoop, ProbeLoopId } from './loop.ts';
export { keySchedule, threefry4x32 } from './threefry.ts';

/** Builds each loop with its seeded input. Building takes a moment and up to 32 MiB; do it untimed. */
export const PROBE_LOOPS: Readonly<Record<ProbeLoopId, () => ProbeLoop>> = {
  sightLine: createSightLine,
  astar: createAstar,
  threefry: createThreefry,
  recordEncode: createRecordEncode,
};

/** Builds each calibration loop; the memory walk fills 64 MiB. */
export const CALIBRATION_LOOPS: Readonly<Record<CalibrationLoopId, () => ProbeLoop>> = {
  arithmetic: createArithmetic,
  memoryWalk: createMemoryWalk,
};

/**
 * Runs of each loop in one round of the sustained run; a round is its one "operation". Each loop takes
 * roughly a quarter of a round in Electron, so no loop decides the figure alone.
 */
export const SUSTAINED_ROUND: Readonly<Record<ProbeLoopId, number>> = {
  sightLine: 3,
  astar: 1,
  threefry: 11,
  recordEncode: 36,
};
