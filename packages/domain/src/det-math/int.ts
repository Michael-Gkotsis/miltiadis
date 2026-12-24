/**
 * Integer arithmetic inside doubles: division with a stated rounding and the high half of wide products
 * (M2 plan 4.2, SIM-DET-04).
 *
 * @remarks
 * Owns: `divFloor`, `divCeil`, `divRound`, `mulDivFloor`, `mulQ16`, `mulhi`, `clampInt`.
 * Does not own: integer roots (`isqrt.ts`), angles (`bam.ts`, `atan2-bam.ts`).
 * Runs in: every runtime. No DOM, no Node imports. No allocation.
 *
 * INVARIANT: arguments are integers inside the bounds that each function states; nothing checks them,
 * because the kernels call these per cell. No function returns -0, whose bytes differ from those of 0.
 *
 * DETERMINISM: integers below 2^53 and one correctly rounded division. Test: `int.property.test.ts`, against
 * `BigInt`.
 */
import { ceil, floor, imul } from './exact.ts';

/**
 * The greatest integer not above `a / b`, for a magnitude of `a` and a positive `b` below 2^53.
 *
 * DETERMINISM: exact. A quotient that is no integer differs from the next integer n by at least 1 / b,
 * which is more than half the spacing of doubles at n while |n b| stays below 2^53 + b, so the
 * division never rounds onto n.
 */
// The added 0 turns -0 into 0.
export const divFloor = (a: number, b: number): number => floor(a / b) + 0;

/**
 * The least integer not below `a / b`, for a magnitude of `a` and a positive `b` below 2^53.
 *
 * DETERMINISM: exact, as `divFloor`.
 */
export const divCeil = (a: number, b: number): number => ceil(a / b) + 0;

/**
 * The integer nearest to `a / b`, a half upwards (`divRound(-3, 2)` is -1), for a positive
 * `b` and |a| + b below 2^53.
 *
 * DETERMINISM: exact: the product is at most |a| + b in magnitude.
 */
export function divRound(a: number, b: number): number {
  const q = divFloor(a, b);
  return 2 * (a - q * b) >= b ? q + 1 : q;
}

/**
 * The greatest integer not above `a b / c`, for |a b| and a positive `c` below 2^53.
 *
 * DETERMINISM: exact, as `divFloor`.
 */
export const mulDivFloor = (a: number, b: number, c: number): number => divFloor(a * b, c);

/**
 * The product of two int32 in Q16.16: floor(a b / 2^16), wrapped to int32.
 *
 * DETERMINISM: 32-bit operations; the one product of two 16-bit halves is below 2^32.
 */
export function mulQ16(a: number, b: number): number {
  const aLow = a & 0xffff;
  const aHigh = a >> 16;
  const bLow = b & 0xffff;
  const bHigh = b >> 16;
  return (
    ((imul(aHigh, bHigh) << 16) + imul(aHigh, bLow) + imul(aLow, bHigh) + ((aLow * bLow) >>> 16)) |
    0
  );
}

/**
 * The high 32 bits of the product of two uint32.
 *
 * DETERMINISM: sums of 32-bit parts, each below 2^34.
 */
export function mulhi(a: number, b: number): number {
  const aLow = a & 0xffff;
  const aHigh = a >>> 16;
  const bLow = b & 0xffff;
  const bHigh = b >>> 16;
  const lowHigh = aLow * bHigh;
  const highLow = aHigh * bLow;
  const middle = ((aLow * bLow) >>> 16) + (lowHigh & 0xffff) + (highLow & 0xffff);
  return (aHigh * bHigh + (lowHigh >>> 16) + (highLow >>> 16) + (middle >>> 16)) >>> 0;
}

/** `x` brought into `least` to `most`. */
export const clampInt = (x: number, least: number, most: number): number =>
  x < least ? least : x > most ? most : x;
