/**
 * The datums beside WGS 84 and the shift of a position from one to the other (M1 plan 4.13).
 *
 * @remarks
 * Owns: the closed list of datums, for each its ellipsoid, the EPSG transformation to WGS 84, its stated
 * accuracy and where it is used; `datumFromWgs84` and `wgs84FromDatum`.
 * Does not own: projections and grids (`transverse-mercator.ts`, `crs.ts`); heights: a position is taken to
 * lie on its ellipsoid, as PROJ takes a position without a height.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * Both transformations are approximate: three translations of the geocentric coordinates (EPSG method
 * 9603). The accuracy is the one that the EPSG registry states, not one that was measured here, and no
 * coordinate in the datum is better than it. The parameters are those of registry version 12.029.
 *
 * - ED50: EPSG:1133, "ED50 to WGS 84 (1)", the mean of 85 stations in western Europe, whose area names
 *   Greece; 10 m. The one for Greece alone, EPSG:1140, rests on 2 stations and states 44 m.
 * - GGRS87: EPSG:1272, "GGRS87 to WGS 84 (1)", Greece onshore; 1 m.
 *
 * DETERMINISM: `det-math` in one fixed order, and three steps of Bowring's method with no early exit.
 * Test: `geo.golden.test.ts`.
 *
 * Accuracy of the arithmetic: PROJ agrees to 0.01 mm. A shift and its inverse leave up to a few
 * millimetres, because both drop the height that the other ellipsoid gives. Test: `crs.test.ts`.
 */
import { atan, atan2 } from '../det-math/atan.ts';
import { sqrt } from '../det-math/exact.ts';
import { sinCos } from '../det-math/trig.ts';
import { GRS80, INTERNATIONAL_1924, WGS84, type Ellipsoid } from './ellipsoid.ts';
import {
  DEGREES_PER_RADIAN,
  isPosition,
  normalizeLongitude,
  RADIANS_PER_DEGREE,
} from './geodetic.ts';
import { GeoStatus } from './transverse-mercator.ts';

/** The name of a datum. */
export type DatumId = 'wgs84' | 'ed50' | 'ggrs87';

/** A rectangle in degrees on WGS 84, its edges included. */
export interface DatumArea {
  readonly west: number;
  readonly south: number;
  readonly east: number;
  readonly north: number;
}

/** A datum and its transformation to WGS 84. */
export interface Datum {
  readonly ellipsoid: Ellipsoid;
  /** UNITS: metres to add to the geocentric X, Y and Z of the datum to have those of WGS 84. */
  readonly toWgs84M: readonly [number, number, number];
  /** The EPSG code of the transformation; null for WGS 84 itself. */
  readonly transformationEpsg: number | null;
  /** The accuracy that EPSG states for the transformation, in metres. */
  readonly accuracyM: number;
  /**
   * Where the transformation is used. It is a rectangle around the area that EPSG names, so it also holds
   * places that EPSG does not name.
   */
  readonly area: DatumArea;
}

/** Ellipsoid, transformation and area of each datum; the module header says why these transformations. */
export const DATUMS: Readonly<Record<DatumId, Datum>> = {
  wgs84: {
    ellipsoid: WGS84,
    toWgs84M: [0, 0, 0],
    transformationEpsg: null,
    accuracyM: 0,
    area: { west: -180, south: -90, east: 180, north: 90 },
  },
  ed50: {
    ellipsoid: INTERNATIONAL_1924,
    toWgs84M: [-87, -98, -121],
    transformationEpsg: 1133,
    accuracyM: 10,
    // By EPSG 9.56 W to 31.59 E and 34.88 to 71.24 N. The southern edge takes in Gavdos, at 34.8 N.
    area: { west: -10, south: 34, east: 32, north: 72 },
  },
  ggrs87: {
    ellipsoid: GRS80,
    toWgs84M: [-199.87, 74.79, 246.62],
    transformationEpsg: 1272,
    accuracyM: 1,
    // By EPSG 19.57 to 28.30 E and 34.88 to 41.75 N. The edges take in Gavdos and Kastellorizo, at 29.6 E.
    area: { west: 19, south: 34, east: 29.9, north: 42 },
  },
};

/** UNITS: [0] sine, [1] cosine of the last angle. */
const trig = new Float64Array(2);

/** Whether a WGS 84 position lies where the transformation of a datum is used; false for NaN. */
export function isInArea({ area }: Datum, latDeg: number, lonDeg: number): boolean {
  const lon = normalizeLongitude(lonDeg);
  return latDeg >= area.south && latDeg <= area.north && lon >= area.west && lon <= area.east;
}

/**
 * Moves a position on the ellipsoid `from` to the ellipsoid `to`, whose geocentric coordinates are larger
 * by `sign` times `shiftM`. The caller has checked that the position lies far from the poles.
 *
 * UNITS: `out` is [0] latitude and [1] longitude in degrees.
 *
 * DETERMINISM: see the module header.
 */
function shift(
  from: Ellipsoid,
  to: Ellipsoid,
  shiftM: readonly [number, number, number],
  sign: 1 | -1,
  latDeg: number,
  lonDeg: number,
  out: Float64Array,
): void {
  sinCos(latDeg * RADIANS_PER_DEGREE, trig);
  // SAFETY: `trig` has two elements, so `?? 0` never applies.
  const sinLat = trig[0] ?? 0;
  const cosLat = trig[1] ?? 0;
  sinCos(lonDeg * RADIANS_PER_DEGREE, trig);
  const sinLon = trig[0] ?? 0;
  const cosLon = trig[1] ?? 0;
  const normal = from.semiMajorM / sqrt(1 - from.eccentricitySquared * (sinLat * sinLat));
  const x = normal * cosLat * cosLon + sign * shiftM[0];
  const y = normal * cosLat * sinLon + sign * shiftM[1];
  const z = normal * (1 - from.eccentricitySquared) * sinLat + sign * shiftM[2];

  // Bowring (1976) on tangents: t is that of the reduced latitude, `tau` that of the latitude. On the
  // ellipsoid the start is exact, so near it the steps end at the last bits.
  const p = sqrt(x * x + y * y);
  const axisRatio = to.semiMinorM / to.semiMajorM;
  const alongAxis = (to.eccentricitySquared * to.semiMajorM) / axisRatio;
  const acrossAxis = to.eccentricitySquared * to.semiMajorM;
  let tau = z / (p * (1 - to.eccentricitySquared));
  for (let step = 0; step < 3; step += 1) {
    const t = axisRatio * tau;
    const cosine = 1 / sqrt(1 + t * t);
    const sine = t * cosine;
    tau = (z + alongAxis * (sine * sine * sine)) / (p - acrossAxis * (cosine * cosine * cosine));
  }
  out[0] = atan(tau) * DEGREES_PER_RADIAN;
  out[1] = atan2(y, x) * DEGREES_PER_RADIAN;
}

/**
 * Writes the degrees on a datum of a WGS 84 position, without a check: the caller knows that the position
 * lies in the area of the datum or close to it.
 *
 * UNITS: `out` is [0] latitude and [1] longitude in degrees.
 */
export function shiftFromWgs84(
  datum: Datum,
  latDeg: number,
  lonDeg: number,
  out: Float64Array,
): void {
  if (datum.transformationEpsg === null) {
    out[0] = latDeg;
    out[1] = lonDeg;
  } else {
    shift(WGS84, datum.ellipsoid, datum.toWgs84M, -1, latDeg, lonDeg, out);
  }
}

/** The way back from `shiftFromWgs84`, on the same terms. */
export function shiftToWgs84(
  datum: Datum,
  latDeg: number,
  lonDeg: number,
  out: Float64Array,
): void {
  if (datum.transformationEpsg === null) {
    out[0] = latDeg;
    out[1] = lonDeg;
  } else {
    shift(datum.ellipsoid, WGS84, datum.toWgs84M, 1, latDeg, lonDeg, out);
  }
}

/**
 * Finds the degrees of a WGS 84 position on another datum.
 *
 * @remarks
 * The caller owns `out`, which has at least two elements and is unchanged unless the answer is `Ok`.
 *
 * UNITS: `out` is [0] latitude and [1] longitude in degrees on the datum.
 *
 * DETERMINISM: see the module header.
 *
 * @returns `Range` for numbers that are no position; `OutOfArea` where the transformation is not used.
 */
export function datumFromWgs84(
  id: DatumId,
  latDeg: number,
  lonDeg: number,
  out: Float64Array,
): GeoStatus {
  if (!isPosition(latDeg, lonDeg)) return GeoStatus.Range;
  const datum = DATUMS[id];
  if (!isInArea(datum, latDeg, lonDeg)) return GeoStatus.OutOfArea;
  shiftFromWgs84(datum, latDeg, lonDeg, out);
  return GeoStatus.Ok;
}

/**
 * Finds the WGS 84 position of degrees on another datum.
 *
 * @remarks
 * The caller owns `out`, which has at least two elements and holds a result only when the answer is `Ok`.
 *
 * UNITS: `out` is [0] latitude and [1] longitude in degrees on WGS 84.
 *
 * DETERMINISM: see the module header.
 *
 * @returns `Range` for numbers that are no position; `OutOfArea` when the result lies where the
 *   transformation is not used.
 */
export function wgs84FromDatum(
  id: DatumId,
  latDeg: number,
  lonDeg: number,
  out: Float64Array,
): GeoStatus {
  if (!isPosition(latDeg, lonDeg)) return GeoStatus.Range;
  const datum = DATUMS[id];
  shiftToWgs84(datum, latDeg, lonDeg, out);
  // SAFETY: elements 0 and 1 were just written, so `?? NaN` never applies.
  return isInArea(datum, out[0] ?? NaN, out[1] ?? NaN) ? GeoStatus.Ok : GeoStatus.OutOfArea;
}
