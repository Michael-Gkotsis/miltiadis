/**
 * Sub-path `@miltiadis/domain/det-math`: mathematical functions that give the same bits on every
 * runtime (M1 plan 4.1, 7.1).
 *
 * @remarks
 * Owns: the public surface of the sub-path: the 12 exact members of `Math`; the 14 float functions built
 * from them (doubles in, doubles out, angles in radians); and the integer half (M2 plan 4.2, 4.3):
 * division, integer roots, binary angles and the curvature of the earth. Nothing allocates.
 * Does not own: the lint rule that keeps `Math` out of the engines.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * INVARIANT: an argument outside the domain of a float function throws `InvariantError` `det.domain`, so
 * none returns NaN or an infinity. Callers validate first; the throw marks a bug. The integer functions
 * state their bounds and check nothing, because kernels call them per cell.
 *
 * @packageDocumentation
 */

export {
  abs,
  ceil,
  clz32,
  floor,
  fround,
  imul,
  max,
  min,
  round,
  sign,
  sqrt,
  trunc,
} from './exact.ts';
export { cos, sin, sinCos, tan } from './trig.ts';
export { atan, atan2 } from './atan.ts';
export { exp, expm1, log, log1p } from './exp-log.ts';
export { asinh, atanh, cosh, sinh } from './hyperbolic.ts';
export { clampInt, divCeil, divFloor, divRound, mulDivFloor, mulhi, mulQ16 } from './int.ts';
export { isqrt32, isqrt53 } from './isqrt.ts';
export type { Bam16 } from './bam.ts';
export { bam16, bamDiff16, cosQ15, sinQ15 } from './bam.ts';
export { atan2Bam32 } from './atan2-bam.ts';
export { bulgeMm, CURVATURE_DENOMINATOR, dropMm, dropUm } from './curvature.ts';
