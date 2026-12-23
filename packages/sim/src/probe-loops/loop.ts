/**
 * What the probe loops share: their shape, their seeded input and their checksum.
 *
 * @remarks
 * Owns: `ProbeLoop`, the xorshift32 stream that fills an input, and `fold`.
 * Does not own: any one loop.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * DETERMINISM: 32-bit integer operations only, so a loop gives the same checksum on every machine.
 */
import { imul } from '@miltiadis/domain';

/** The four kernel loops. */
export type ProbeLoopId = 'sightLine' | 'astar' | 'threefry' | 'recordEncode';
/** The two calibration loops, which scale one machine's times to another's (M0 plan 4.8). */
export type CalibrationLoopId = 'arithmetic' | 'memoryWalk';

/** One loop, ready to run. */
export interface ProbeLoop {
  /** Operations in one run: for example walk steps, expanded nodes or records. */
  readonly opsPerRun: number;
  /** What `run` returns when the machine computed right. */
  readonly expected: number;
  /**
   * Does the work once, always the same, and returns a checksum of all of it, so that no part can be
   * optimised away (PERF-MSR-01). It allocates nothing.
   */
  readonly run: () => number;
}

/** Folds the integer `value` into the checksum `h`. */
export function fold(h: number, value: number): number {
  const mixed = imul(h ^ value, 0x9e3779b1);
  return (mixed ^ (mixed >>> 15)) >>> 0;
}

/** The seeded stream of 32-bit words that fills the loops' inputs. */
export function seededWords(seed: number): () => number {
  let x = seed >>> 0;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return x >>> 0;
  };
}
