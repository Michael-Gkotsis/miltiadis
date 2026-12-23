/**
 * The seeded integer generator of the test and tool code: the same seed gives the same integers on
 * every runtime.
 *
 * @remarks
 * Owns: `seededInts`, used by tests and by the bootstrap of the benchmark gate (M0 plan 4.8).
 * Does not own: the random streams of a run. Those come from Threefry-4x32-20, addressed by (seed,
 * purpose, entity; tick, subject, attempt) (shared decisions 3.2, M8); this generator never feeds a
 * recorded result.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * Definition: a Weyl sequence `s += 0x9E3779B9 (mod 2^32)`, each state passed through the murmur3
 * 32-bit finaliser (fmix32). Every 32-bit seed is valid and the period is 2^32.
 *
 * DETERMINISM: integer operations only (`imul`, shifts, `>>> 0`). Test: `seeded-ints.test.ts`,
 * against values from an independent script.
 */
import { InvariantError } from '../core/errors.ts';
import { imul } from '../det-math/exact.ts';

/** A stream of seeded integers. */
export interface SeededInts {
  /** The next integer in 0 to 2^32 - 1. */
  nextU32(): number;
  /**
   * The next integer in 0 to `bound - 1`, without modulo bias (draws below 2^32 mod `bound` are
   * rejected and drawn again).
   *
   * @throws InvariantError `seeded-ints.bad-bound` unless `bound` is an integer in 1 to 2^32.
   */
  below(bound: number): number;
}

const TWO_TO_32 = 0x1_0000_0000;

/**
 * A generator whose sequence depends only on `seed` (its low 32 bits, as `seed >>> 0` reads them).
 */
export function seededInts(seed: number): SeededInts {
  let state = seed >>> 0;
  const nextU32 = (): number => {
    state = (state + 0x9e3779b9) >>> 0;
    let z = state;
    z = imul(z ^ (z >>> 16), 0x85ebca6b);
    z = imul(z ^ (z >>> 13), 0xc2b2ae35);
    return (z ^ (z >>> 16)) >>> 0;
  };
  return {
    nextU32,
    below(bound: number): number {
      if (!Number.isInteger(bound) || bound < 1 || bound > TWO_TO_32) {
        throw new InvariantError('seeded-ints.bad-bound', { data: { bound } });
      }
      // Both operands are integers below 2^53, so `%` is exact.
      const threshold = (TWO_TO_32 - bound) % bound;
      for (;;) {
        const r = nextU32();
        if (r >= threshold) return r % bound;
      }
    },
  };
}
