/**
 * How far the curved earth stands between two points that look at each other (M2 plan 4.3).
 *
 * @remarks
 * Owns: `dropMm`, `dropUm`, `bulgeMm`.
 * Does not own: the walk that carries the bulge from step to step without dividing (the kernels, which are
 * tested against these); whether curvature applies (the request).
 * Runs in: every runtime. No DOM, no Node imports. No allocation.
 *
 * Model: a sphere of radius R = 6,378,137 m with the light path bent by refraction, coefficient 6/7 as
 * GDAL has it, so drop(d) = (6/7) d^2 / (2 R). This is the choice `TER-CURV-V1` of docs/assumptions/terrain.md.
 *
 * UNITS: millimetres, and micrometres where the name says so. Distances up to 30 km.
 *
 * DETERMINISM: integers; every product is below 2^53 up to 30 km (6 d^2 = 5.4e15, and
 * D k (n - k) = 6.4e15). Test: `int.property.test.ts`.
 */
import { divFloor } from './int.ts';

/** 14 R in millimetres: drop(d) = 6 d^2 / this. */
export const CURVATURE_DENOMINATOR = 89_293_918_000;

/** The drop at the distance `dMm`, to the nearest millimetre, a half upwards. */
export const dropMm = (dMm: number): number =>
  divFloor(6 * dMm * dMm + CURVATURE_DENOMINATOR / 2, CURVATURE_DENOMINATOR);

/** The drop in micrometres, rounded down, at a distance whose square is `squareMm2`. */
export function dropUm(squareMm2: number): number {
  const whole = divFloor(6 * squareMm2, CURVATURE_DENOMINATOR);
  const rest = 6 * squareMm2 - whole * CURVATURE_DENOMINATOR;
  return whole * 1000 + divFloor(rest * 1000, CURVATURE_DENOMINATOR);
}

/**
 * The height of the curved earth above the straight chord at step `k` of the `n` of a ray, to the nearest
 * millimetre, for the drop `dUm` over its whole length. It is the same from either end.
 *
 * `k` is 0 to `n`, and `n` at most 20,480.
 */
export const bulgeMm = (dUm: number, k: number, n: number): number =>
  divFloor(dUm * (k * (n - k)) + 500 * n * n, 1000 * n * n);
