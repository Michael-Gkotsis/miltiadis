/**
 * Sub-path `@miltiadis/domain/det-math`: mathematical functions that give the same bits on every
 * runtime (M1 plan 4.1, 7.1).
 *
 * @remarks
 * Owns: the public surface of the sub-path: the 12 exact members of `Math` and the 14 float functions
 * built from them. Doubles in, doubles out, no allocation; angles are in radians.
 * Does not own: the integer half (integer root, CORDIC, binary-angle tables), which M2 adds to this
 * folder; the lint rule that keeps `Math` out of the engines.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * INVARIANT: an argument outside a function's domain throws `InvariantError` `det.domain`, so no
 * function returns NaN or an infinity. Callers validate first; the throw marks a bug.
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
