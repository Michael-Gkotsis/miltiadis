/**
 * Binary angles of 16 bits and their sine and cosine from a committed table (M2 plan 4.2, SIM-DET-05).
 *
 * @remarks
 * Owns: `Bam16`, `bam16`, `bamDiff16`, `sinQ15`, `cosQ15`.
 * Does not own: `Bam32`-sized bearings, each with its north (`../geo/bearing.ts`); the angle of a vector
 * (`atan2-bam.ts`); the table (`trig-table.generated.ts`).
 * Runs in: every runtime. No DOM, no Node imports. No allocation.
 *
 * UNITS: a `Bam16` is a whole number of 2^-16 turns (0.0055 degrees), 0 to 65,535. Its sense and its zero
 * are the caller's: a heading counts clockwise from grid north, so its east part is the sine.
 *
 * DETERMINISM: integers only. Test: `int.property.test.ts` (symmetry, monotone in a quadrant, distance from the
 * true sine).
 */
import type { Brand } from '../core/brand.ts';
import { SIN_Q15_QUARTER } from './trig-table.generated.ts';

/** An angle in 2^-16 turns, 0 to 65,535. */
export type Bam16 = Brand<number, 'Bam16'>;

/** The angle `units` 2^-16 turns, brought into one turn. */
export const bam16 = (units: number): Bam16 => (units & 0xffff) as Bam16; // SAFETY: the mask leaves 0 to 65,535

/** The signed shortest turn from `b` to `a`, -32,768 to 32,767. */
export const bamDiff16 = (a: Bam16, b: Bam16): number => ((a - b) << 16) >> 16;

/** The sine of `units` of the first quarter, 0 to 16,384, between the entries of the table. */
function quarter(units: number): number {
  const at = units >> 2;
  const part = units & 3;
  // SAFETY: the table has 4,097 entries and `at` is at most 4,096, where `part` is 0.
  const here = SIN_Q15_QUARTER[at] ?? 0;
  const next = SIN_Q15_QUARTER[at + 1] ?? here;
  return (here * (4 - part) + next * part + 2) >> 2;
}

/** 2^15 sin(a) rounded, -32,768 to 32,768. */
export function sinQ15(a: Bam16): number {
  const half = a & 0x7fff;
  const value = quarter(half > 0x4000 ? 0x8000 - half : half);
  // Written as a difference, so that no -0 comes out.
  return a >= 0x8000 ? 0 - value : value;
}

/** 2^15 cos(a) rounded, -32,768 to 32,768. */
export const cosQ15 = (a: Bam16): number => sinQ15(bam16(a + 0x4000));
