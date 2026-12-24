/**
 * The angle of an integer vector as a 32-bit binary angle, by CORDIC (M2 plan 4.2, SIM-DET-06).
 *
 * @remarks
 * Owns: `atan2Bam32`.
 * Does not own: the float `atan2` (`atan.ts`); which axis is north (the caller).
 * Runs in: every runtime. No DOM, no Node imports. No allocation.
 *
 * UNITS: the result counts 2^-32 turns from the positive x axis towards the positive y axis. A caller that
 * wants a bearing clockwise from north passes east as `y` and north as `x`.
 *
 * DETERMINISM: shifts and sums of int32. Test: `int.property.test.ts` (octant symmetry, distance from the true
 * angle).
 */
import { CORDIC_ANGLES } from './trig-table.generated.ts';

/** The least magnitude of the larger component after scaling, which bounds the loss in the shifts. */
const FULL = 0x0800_0000;

/**
 * The angle of the vector (`x`, `y`), both of magnitude below 2^29; 0 for the zero vector. It is within
 * 2^-17 turns of the true angle.
 */
export function atan2Bam32(y: number, x: number): number {
  if (x === 0 && y === 0) return 0;
  let u = x | 0;
  let v = y | 0;
  let angle = 0;
  if (u < 0) {
    u = -u;
    v = -v;
    angle = 0x8000_0000 | 0;
  }
  // A short vector is scaled up, so that the shifts below do not throw its bits away. The gain of CORDIC,
  // 1.65, and the root of 2 of a diagonal keep every sum below 2^31.
  while (u < FULL && v < FULL && v > -FULL) {
    u <<= 1;
    v <<= 1;
  }
  for (let i = 0; i < CORDIC_ANGLES.length; i += 1) {
    const du = u >> i;
    const dv = v >> i;
    // SAFETY: `i` is inside the table, so `?? 0` never applies.
    const turn = CORDIC_ANGLES[i] ?? 0;
    if (v > 0) {
      u += dv;
      v -= du;
      angle = (angle + turn) | 0;
    } else if (v < 0) {
      u -= dv;
      v += du;
      angle = (angle - turn) | 0;
    } else {
      break;
    }
  }
  return angle >>> 0;
}
