/**
 * Positions on the ellipsoid: the type, its valid range and the arithmetic of longitudes (M1 plan 7.1).
 *
 * @remarks
 * Owns: `Geodetic`, `GeoError`, the range check and the wrap of longitudes that every `geo` module uses.
 * Does not own: projections, zones, bearings; the text of a position.
 * Runs in: every runtime. No DOM, no Node imports.
 */
import { abs, round } from '../det-math/exact.ts';

/** A position in degrees, on WGS 84 unless a function says otherwise: latitude north positive, longitude east positive. */
export interface Geodetic {
  /** -90 to 90. */
  readonly latDeg: number;
  /** -360 to 360; a whole turn makes no difference. */
  readonly lonDeg: number;
}

/**
 * Why a position has no answer: `geo.range` for numbers that are no position, `geo.out-of-zone` for one
 * too far from the central meridian, `geo.out-of-area` for one where the transformation of a datum is not
 * used, `geo.no-convergence` for two points almost opposite on the globe,
 * `mgrs.polar` for a position outside 80 S to 84 N.
 */
export interface GeoError {
  /** The stable code. */
  readonly code:
    'geo.range' | 'geo.out-of-zone' | 'geo.out-of-area' | 'geo.no-convergence' | 'mgrs.polar';
}

/** Radians of one degree. */
export const RADIANS_PER_DEGREE = 0.017453292519943295;

/** Degrees of one radian. */
export const DEGREES_PER_RADIAN = 57.29577951308232;

/** Whether the two numbers are a position; false for NaN. */
export const isPosition = (latDeg: number, lonDeg: number): boolean =>
  abs(latDeg) <= 90 && abs(lonDeg) <= 360;

/** The way from one longitude to another, the short way round: -180 to 180 degrees. */
export function longitudeDifference(fromDeg: number, toDeg: number): number {
  const way = toDeg - fromDeg;
  return way - 360 * round(way / 360);
}

/** The same meridian in the range from -180 up to, and not including, 180 degrees. */
export function normalizeLongitude(lonDeg: number): number {
  if (lonDeg >= -180 && lonDeg < 180) return lonDeg;
  const wrapped = longitudeDifference(0, lonDeg);
  return wrapped >= 180 ? -180 : wrapped;
}
