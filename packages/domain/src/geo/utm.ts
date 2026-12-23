/**
 * UTM on WGS 84: which zone and latitude band a position lies in, and its coordinates (M1 plan 4.3, 7.1).
 *
 * @remarks
 * Owns: the `UtmZone` brand and its casts, the zone rule with the exceptions of Norway and Svalbard, the
 * band letters, `UtmPoint` and its two conversions.
 * Does not own: the projection (`transverse-mercator.ts`); references as text (`mgrs.ts`); the working
 * grid of a terrain pack (`pack-frame.ts`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * INVARIANT: every edge belongs to the zone east of it and to the band north of it. The rules divide a
 * coordinate by the width of a zone or a band and never add to it first, so the double next to an edge
 * stays on its own side.
 */
import type { Brand } from '../core/brand.ts';
import { InvariantError } from '../core/errors.ts';
import { err, ok, type Result } from '../core/result.ts';
import { floor, min } from '../det-math/exact.ts';
import { isPosition, normalizeLongitude, type Geodetic, type GeoError } from './geodetic.ts';
import { GeoStatus, tmForward, tmInverse } from './transverse-mercator.ts';

/** The number of a UTM zone, 1 to 60. */
export type UtmZone = Brand<number, 'UtmZone'>;

/** Coordinates in one UTM zone, which need not be the zone that the position lies in. */
export interface UtmPoint {
  readonly zone: UtmZone;
  /** True when the northing holds the false northing of the southern hemisphere, 10,000,000 m. */
  readonly south: boolean;
  readonly eastingM: number;
  readonly northingM: number;
}

/** The latitude bands of UTM, each 8 degrees high from 80 S, the last one 12; I and O are not used. */
export const BAND_LETTERS = 'CDEFGHJKLMNPQRSTUVWX';

/** The ends of UTM; the polar grid takes over beyond them. */
const SOUTH_END_DEG = -80;
const NORTH_END_DEG = 84;

/** UNITS: the layouts of `tmForward` and `tmInverse`. */
const scratch = new Float64Array(4);

/**
 * The zone with this number.
 *
 * @throws InvariantError `geo.bad-zone` unless `zone` is an integer from 1 to 60.
 */
export function utmZone(zone: number): UtmZone {
  if (!Number.isInteger(zone) || zone < 1 || zone > 60) {
    throw new InvariantError('geo.bad-zone', { data: { zone } });
  }
  return zone as UtmZone; // SAFETY: checked on the line above
}

/** The longitude of the central meridian of a zone, in degrees. */
export const centralMeridianOf = (zone: UtmZone): number => zone * 6 - 183;

/** The letter of the latitude band; the caller has checked that the latitude is from -80 to 84. */
export const bandLetterOf = (latDeg: number): string =>
  BAND_LETTERS.charAt(min(floor(latDeg / 8) + 10, 19));

/** The zone where it differs from the strip of 6 degrees: south-west Norway and Svalbard. */
function exceptionalZone(latDeg: number, lonDeg: number): number | undefined {
  if (latDeg >= 56 && latDeg < 64) return lonDeg >= 3 && lonDeg < 12 ? 32 : undefined;
  if (latDeg < 72 || lonDeg < 0 || lonDeg >= 42) return undefined;
  if (lonDeg < 9) return 31;
  if (lonDeg < 21) return 33;
  return lonDeg < 33 ? 35 : 37;
}

/**
 * The true zone of a position.
 *
 * @returns `geo.range` for numbers that are no position; `mgrs.polar` outside 80 S to 84 N.
 */
export function utmZoneOf(p: Geodetic): Result<UtmZone, GeoError> {
  if (!isPosition(p.latDeg, p.lonDeg)) return err({ code: 'geo.range' });
  if (p.latDeg < SOUTH_END_DEG || p.latDeg > NORTH_END_DEG) return err({ code: 'mgrs.polar' });
  const lonDeg = normalizeLongitude(p.lonDeg);
  // SAFETY: a normalised longitude gives 1 to 60, and the exceptions are 31 to 37.
  return ok((exceptionalZone(p.latDeg, lonDeg) ?? floor(lonDeg / 6) + 31) as UtmZone);
}

/**
 * The coordinates of a position in its true zone, or in `zone` when it is given.
 *
 * @returns `geo.range` and `mgrs.polar` as `utmZoneOf`; `geo.out-of-zone` more than 6 degrees from the
 *   central meridian of the given zone.
 */
export function utmFromGeodetic(p: Geodetic, zone?: UtmZone): Result<UtmPoint, GeoError> {
  const own = utmZoneOf(p);
  if (!own.ok) return own;
  const used = zone ?? own.value;
  const south = p.latDeg < 0;
  const status = tmForward(centralMeridianOf(used), south, p.latDeg, p.lonDeg, scratch);
  if (status !== GeoStatus.Ok) return err({ code: 'geo.out-of-zone' });
  // SAFETY: `scratch` has four elements, so `?? 0` never applies.
  return ok({ zone: used, south, eastingM: scratch[0] ?? 0, northingM: scratch[1] ?? 0 });
}

/**
 * The position of UTM coordinates.
 *
 * @returns `geo.range` for numbers that no position near the zone has; `geo.out-of-zone` more than 6
 *   degrees from its central meridian.
 */
export function geodeticFromUtm(u: UtmPoint): Result<Geodetic, GeoError> {
  const status = tmInverse(centralMeridianOf(u.zone), u.south, u.eastingM, u.northingM, scratch);
  if (status !== GeoStatus.Ok) {
    return err({ code: status === GeoStatus.Range ? 'geo.range' : 'geo.out-of-zone' });
  }
  // SAFETY: `scratch` has four elements, so `?? 0` never applies.
  return ok({ latDeg: scratch[0] ?? 0, lonDeg: scratch[1] ?? 0 });
}
