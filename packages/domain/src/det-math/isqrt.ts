/**
 * Integer square roots, rounded down (M2 plan 4.2, SIM-DET-06).
 *
 * @remarks
 * Owns: `isqrt32` for uint32 and `isqrt53` for every integer that a double holds exactly.
 * Does not own: the correctly rounded float root (`exact.ts`).
 * Runs in: every runtime. No DOM, no Node imports. No allocation.
 *
 * DETERMINISM: the root of IEEE 754 is correctly rounded, and what follows is integer arithmetic.
 * Test: `int.property.test.ts`, at the squares and their neighbours and against `BigInt`.
 */
import { floor, sqrt } from './exact.ts';

/**
 * floor(sqrt(n)) for an integer `n` from 0 up to 2^32 - 1.
 *
 * DETERMINISM: just below a whole k up to 2^16 the largest root is that of k^2 - 1, at least 2^-17 below k.
 * Doubles there are 2^-37 apart, so it never rounds up to k.
 */
export const isqrt32 = (n: number): number => floor(sqrt(n));

/**
 * floor(sqrt(n)) for an integer `n` from 0 up to 2^53 - 1.
 *
 * DETERMINISM: near 2^26.5 the root of k^2 - 1 lies 2^-27.5 below k and doubles are 2^-26 apart, so it can
 * round up to k. The comparison takes that back; k^2 is below 2^53 + 2^28 and even there compares right,
 * because rounding never moves it across n.
 */
export function isqrt53(n: number): number {
  const root = floor(sqrt(n));
  return root * root > n ? root - 1 : root;
}
