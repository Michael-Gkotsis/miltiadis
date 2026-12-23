/**
 * Bearings from grid, true and magnetic north, and the two angles between them (M1 plan 4.7, 7.1).
 *
 * @remarks
 * Owns: the brands `GridBearing`, `TrueBearing`, `MagneticBearing`, `GridConvergence` and `Declination`
 * with every cast to them, their conversions, the bearing between two points of a grid (that of UTM, or of
 * a reference system), and the whole degrees and mils of a readout.
 * Does not own: the true bearing of a line (`geodesic.ts`); the magnetic model that gives a declination;
 * the word that says which north a number counts from (the interface).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * UNITS: every angle is a whole number of 2^-32 turns (8.4e-8 degrees; 0.15 mm at 100 km). A bearing is
 * unsigned, clockwise from its north; convergence and declination are signed, positive to the east.
 *
 * INVARIANT: true = grid + convergence, and magnetic = true - declination. The brands keep a bearing from
 * one north out of a place that expects another (`bearing.type.test.ts`).
 *
 * DETERMINISM: `det-math`, one rounding to a whole number, then integers. Test: `geo.golden.test.ts`.
 */
import type { Brand } from '../core/brand.ts';
import { InvariantError } from '../core/errors.ts';
import { err, ok, type Result } from '../core/result.ts';
import { atan2 } from '../det-math/atan.ts';
import { floor, round, sqrt } from '../det-math/exact.ts';
import { GRID_DEFINITIONS, REFERENCE_SYSTEMS, type ReferenceSystemId } from './crs.ts';
import { datumFromWgs84 } from './datum.ts';
import type { Geodetic, GeoError } from './geodetic.ts';
import { GeoStatus, tmForward, UTM_WGS84, type TmGrid } from './transverse-mercator.ts';
import { centralMeridianOf, utmZoneOf, type UtmZone } from './utm.ts';

/**
 * A bearing from grid north: of the true zone of the point it starts from, or of the single zone of the
 * Greek Grid.
 */
export type GridBearing = Brand<number, 'GridBearing'>;

/** A bearing from true north. */
export type TrueBearing = Brand<number, 'TrueBearing'>;

/** A bearing from magnetic north. */
export type MagneticBearing = Brand<number, 'MagneticBearing'>;

/** The angle from true north to grid north, positive when grid north lies to the east. */
export type GridConvergence = Brand<number, 'GridConvergence'>;

/** The angle from true north to magnetic north, positive when magnetic north lies to the east. */
export type Declination = Brand<number, 'Declination'>;

const UNITS_PER_TURN = 4_294_967_296;
const UNITS_PER_RADIAN = 683565275.5764316;

/** UNITS: the layout of `tmForward`. */
const from = new Float64Array(4);
const to = new Float64Array(4);

/**
 * An angle in degrees in units, brought into one turn from 0.
 *
 * @throws InvariantError `geo.bad-angle` for NaN and the infinities.
 */
function unitsOfDegrees(degrees: number): number {
  if (!Number.isFinite(degrees)) throw new InvariantError('geo.bad-angle');
  const turns = degrees / 360;
  return round((turns - floor(turns)) * UNITS_PER_TURN);
}

/**
 * The true bearing nearest to an angle in degrees; a whole turn makes no difference.
 *
 * @throws InvariantError `geo.bad-angle` for NaN and the infinities.
 */
export const trueBearingFromDegrees = (degrees: number): TrueBearing =>
  (unitsOfDegrees(degrees) >>> 0) as TrueBearing; // SAFETY: `>>> 0` gives an unsigned 32-bit number

/** The true bearing nearest to an angle in radians between -pi and pi. */
export const trueBearingFromRadians = (radians: number): TrueBearing =>
  (round(radians * UNITS_PER_RADIAN) >>> 0) as TrueBearing; // SAFETY: as above

/**
 * The declination nearest to an angle in degrees, east positive.
 *
 * @throws InvariantError `geo.bad-angle` for NaN and the infinities.
 */
export const declinationFromDegrees = (degrees: number): Declination =>
  (unitsOfDegrees(degrees) | 0) as Declination; // SAFETY: `| 0` gives a signed 32-bit number

/** Radians of a true bearing, 0 up to 2 pi. */
export const radiansOf = (bearing: TrueBearing): number => bearing / UNITS_PER_RADIAN;

/** The true bearing of a direction given from grid north, at a point with this convergence. */
export const trueFromGrid = (b: GridBearing, c: GridConvergence): TrueBearing =>
  ((b + c) >>> 0) as TrueBearing; // SAFETY: `>>> 0` takes off whole turns, here and below

/** The grid bearing of a direction given from true north, at a point with this convergence. */
export const gridFromTrue = (b: TrueBearing, c: GridConvergence): GridBearing =>
  ((b - c) >>> 0) as GridBearing;

/** The magnetic bearing of a direction given from true north, at a point with this declination. */
export const magneticFromTrue = (b: TrueBearing, d: Declination): MagneticBearing =>
  ((b - d) >>> 0) as MagneticBearing;

/** The true bearing of a direction given from magnetic north, at a point with this declination. */
export const trueFromMagnetic = (b: MagneticBearing, d: Declination): TrueBearing =>
  ((b + d) >>> 0) as TrueBearing;

/** UNITS: [0] latitude and [1] longitude on the datum of a grid, degrees. */
const onDatum = new Float64Array(2);

/** A straight line on a grid: its bearing from grid north and its length. */
export interface GridLeg {
  readonly bearing: GridBearing;
  /** Metres on the grid, which differ from metres on the ground by the point scale. */
  readonly distanceM: number;
}

/**
 * The line from `a` to `b`, both in degrees on the datum of `tm`, on the grid with the central meridian
 * `lon0Deg`, or in the true zone of `a` when it is null. Northings count from the equator, so that a line
 * across it has its true length.
 */
function legOn(
  tm: TmGrid,
  lon0Deg: number | null,
  a: Geodetic,
  b: Geodetic,
): Result<GridLeg, GeoError> {
  let meridian = lon0Deg;
  if (meridian === null) {
    const zone = utmZoneOf(a);
    if (!zone.ok) return zone;
    meridian = centralMeridianOf(zone.value);
  }
  // A position lies in reach of its own zone, so only a grid with one meridian can refuse the first.
  const first = tmForward(meridian, false, a.latDeg, a.lonDeg, from, tm);
  const status =
    first === GeoStatus.Ok ? tmForward(meridian, false, b.latDeg, b.lonDeg, to, tm) : first;
  if (status !== GeoStatus.Ok) {
    return err({ code: status === GeoStatus.Range ? 'geo.range' : 'geo.out-of-zone' });
  }
  // SAFETY: both arrays have four elements, so `?? 0` never applies.
  const east = (to[0] ?? 0) - (from[0] ?? 0);
  const north = (to[1] ?? 0) - (from[1] ?? 0);
  return ok({
    bearing: (round(atan2(east, north) * UNITS_PER_RADIAN) >>> 0) as GridBearing,
    distanceM: sqrt(east * east + north * north),
  });
}

/**
 * The grid bearing of the straight line on the map from `a` to `b`, in the true zone of `a`.
 *
 * @remarks
 * Computed from the two projected points and not as true bearing minus convergence: the two differ by
 * the curve of the geodesic on the map, 0.0015 degrees on a line of 11 km. Equal points give 0.
 *
 * DETERMINISM: see the module header.
 *
 * @returns `geo.range` for numbers that are no position; `mgrs.polar` when `a` lies outside 80 S to 84 N;
 *   `geo.out-of-zone` when `b` lies more than 6 degrees from the central meridian of the zone.
 */
export function gridBearing(a: Geodetic, b: Geodetic): Result<GridBearing, GeoError> {
  const leg = legOn(UTM_WGS84, null, a, b);
  return leg.ok ? ok(leg.value.bearing) : leg;
}

/**
 * The straight line from `a` to `b` on the grid of a reference system: UTM on WGS 84 or ED50 in the true
 * zone of `a`, or the Greek Grid. Grid north of the Greek Grid and of UTM differ by up to some degrees.
 *
 * DETERMINISM: see the module header.
 *
 * @param system - Whose projection, zone and datum the grid has.
 * @param a - The start, on WGS 84.
 * @param b - The end, on WGS 84.
 * @returns `geo.out-of-area` where the datum of the system is not used; the others as `gridBearing`.
 */
export function referenceGridLeg(
  system: ReferenceSystemId,
  a: Geodetic,
  b: Geodetic,
): Result<GridLeg, GeoError> {
  const { datum, tm, lon0Deg } = GRID_DEFINITIONS[REFERENCE_SYSTEMS[system].grid.id];
  const ends: Geodetic[] = [];
  for (const p of [a, b]) {
    const status = datumFromWgs84(datum, p.latDeg, p.lonDeg, onDatum);
    if (status !== GeoStatus.Ok) {
      return err({ code: status === GeoStatus.Range ? 'geo.range' : 'geo.out-of-area' });
    }
    // SAFETY: `onDatum` has two elements, so `?? 0` never applies.
    ends.push({ latDeg: onDatum[0] ?? 0, lonDeg: onDatum[1] ?? 0 });
  }
  const [own = a, other = b] = ends;
  return legOn(tm ?? UTM_WGS84, lon0Deg, own, other);
}

/**
 * The grid convergence at a position, in its true zone or in `zone` when it is given.
 *
 * @returns `geo.range` for numbers that are no position; `mgrs.polar` outside 80 S to 84 N;
 *   `geo.out-of-zone` more than 6 degrees from the central meridian of the given zone.
 */
export function gridConvergenceAt(p: Geodetic, zone?: UtmZone): Result<GridConvergence, GeoError> {
  const own = utmZoneOf(p);
  if (!own.ok) return own;
  const lon0Deg = centralMeridianOf(zone ?? own.value);
  const status = tmForward(lon0Deg, false, p.latDeg, p.lonDeg, from);
  if (status !== GeoStatus.Ok) return err({ code: 'geo.out-of-zone' });
  // SAFETY: `from` has four elements, and `| 0` gives a signed 32-bit number.
  return ok((round((from[2] ?? 0) * UNITS_PER_RADIAN) | 0) as GridConvergence);
}

/** The nearest whole degree of a bearing, 0 to 359. */
export const bearingToWholeDegrees = (b: GridBearing | TrueBearing | MagneticBearing): number =>
  round((b * 360) / UNITS_PER_TURN) % 360;

/** The nearest whole mil of a bearing, 6,400 to the circle: 0 to 6,399. */
export const bearingToMils = (b: GridBearing | TrueBearing | MagneticBearing): number =>
  round((b * 6400) / UNITS_PER_TURN) % 6400;
