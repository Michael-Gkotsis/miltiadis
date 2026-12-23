/**
 * The bit access of the float functions of `det-math`: the high and low words of a double, powers of
 * two, the rounding error of a quotient and the domain check (M1 plan 4.1).
 *
 * @remarks
 * Owns: the one module-level `Float64Array(1)` through which the ports read and write the words of a
 * double, and `det.domain`, the error of every argument outside a declared domain.
 * Does not own: any approximation; the public names of the sub-path (`index.ts`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * INVARIANT: `words[1]` is the high word (sign, exponent, top 20 bits of the fraction) because every
 * target is little-endian; `assertLittleEndian` checks that at the start of each runtime. Every function
 * writes `cell` before it reads it, so no value passes from one call to another, and no NaN is
 * read as words (`requireDomain` runs first).
 */
import { InvariantError } from '../core/errors.ts';

const cell = new Float64Array(1);
const words = new Uint32Array(cell.buffer);

/**
 * The high word of `x`, signed: negative for a negative `x`.
 *
 * DETERMINISM: a copy of bits, no arithmetic. Test: `det-math.golden.test.ts`.
 */
export function highWord(x: number): number {
  cell[0] = x;
  // SAFETY: `x` is no NaN, whose bits would differ between runtimes. `words` has two elements, so `?? 0`
  // never applies; it only tells the type checker that the read is a number.
  return (words[1] ?? 0) | 0;
}

/**
 * `x` with its high word replaced by the low 32 bits of `high`.
 *
 * DETERMINISM: a copy of bits, no arithmetic. Test: `det-math.golden.test.ts`.
 */
export function withHighWord(x: number, high: number): number {
  cell[0] = x;
  words[1] = high;
  // SAFETY: `words` shares the buffer of `cell`, so this reads the new bits and not `x`.
  return cell[0];
}

/**
 * `x` with its low word set to zero: at most 21 significant bits, so the product of two such values is
 * exact, and so is the product of one with a value of at most 32 bits.
 *
 * DETERMINISM: a copy of bits, no arithmetic. Test: `det-math.golden.test.ts`.
 */
export function clearLowWord(x: number): number {
  cell[0] = x;
  words[0] = 0;
  // SAFETY: `words` shares the buffer of `cell`, so this reads the new bits and not `x`.
  return cell[0];
}

/**
 * 2^k for an integer `k` from -1022 to 1023.
 *
 * DETERMINISM: a copy of bits, no arithmetic. Test: `det-math.golden.test.ts`.
 */
export const powerOfTwo = (k: number): number => withHighWord(0, (1023 + k) << 20);

/**
 * What rounding took from the quotient `q = a / b`: the exact quotient is `q` plus this, to about 20
 * more bits. The magnitudes of `a` and of `b` stay above 2^-900, so that no product underflows.
 *
 * DETERMINISM: `+ - * /` only. The first two products are exact (`clearLowWord`), and so are the
 * subtractions of them. Test: `det-math.golden.test.ts`.
 */
export function quotientError(a: number, b: number, q: number): number {
  const qHigh = clearLowWord(q);
  const bHigh = clearLowWord(b);
  return (a - qHigh * bHigh - qHigh * (b - bHigh) - (q - qHigh) * b) / b;
}

/**
 * Throws unless `isInside` holds: the argument of the function `name` is in its declared domain.
 *
 * The error names the function and not the argument, which may come from a coordinate (STD-LOG-02).
 *
 * @throws InvariantError `det.domain` when `isInside` is false: a bug in the caller, never bad data.
 */
export function requireDomain(isInside: boolean, name: string): void {
  if (!isInside) throw new InvariantError('det.domain', { data: { function: name } });
}
