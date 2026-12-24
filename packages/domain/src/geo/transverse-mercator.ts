/**
 * The transverse Mercator projection, forward and inverse, with grid convergence and point scale
 * (M1 plan 4.2).
 *
 * @remarks
 * Owns: Krüger's series in Karney's formulation, `TmGrid` with the grids of the three datums,
 * `tmForward` and `tmInverse` for UTM on WGS 84 or another of these grids, and the projection without
 * their checks for `geo` itself (`projectForward`, `projectInverse`).
 * Does not own: which zone a position lies in (`utm.ts`); the constants (`ellipsoid.ts`);
 * the shift between datums (`datum.ts`), without which a position of one datum is wrong in another's grid.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * Hot path: a status code instead of a `Result`, and the caller's array instead of a new object. The
 * scratch arrays are module state, which is safe because the functions are synchronous.
 *
 * DETERMINISM: `+ - * /`, `sqrt`, `abs`, `round` and `det-math` in one fixed order. The sums run from
 * the sixth term down to the first; the inverse takes exactly four Newton steps with no early exit.
 * Test: `geo.golden.test.ts`.
 *
 * Accuracy: PROJ and GeographicLib agree to 0.01 mm, the resolution of the files.
 * Test: `reference.golden.test.ts`,
 * and for the other ellipsoids `crs.test.ts`.
 */
import { atan, atan2 } from '../det-math/atan.ts';
import { abs, sqrt } from '../det-math/exact.ts';
import { asinh, atanh, cosh, sinh } from '../det-math/hyperbolic.ts';
import { sinCos, tan } from '../det-math/trig.ts';
import { GRS80, INTERNATIONAL_1924, WGS84, type Ellipsoid } from './ellipsoid.ts';
import {
  DEGREES_PER_RADIAN,
  isPosition,
  longitudeDifference,
  normalizeLongitude,
  RADIANS_PER_DEGREE,
} from './geodetic.ts';

/** The outcome of a hot-path function of `geo`; its array holds a result only after `Ok`. */
export const GeoStatus = {
  Ok: 0,
  /** An argument is no position or no grid coordinate. */
  Range: 1,
  /** The position lies more than 6 degrees from the central meridian, or out of reach of the frame. */
  OutOfZone: 2,
  /** The position lies where the transformation of its datum is not used (`datum.ts`). */
  OutOfArea: 3,
} as const;

/** One of the values of `GeoStatus`. */
export type GeoStatus = (typeof GeoStatus)[keyof typeof GeoStatus];

/** The constants of one family of transverse Mercator grids; the central meridian is an argument. */
export interface TmGrid {
  /** The ellipsoid of the datum. */
  readonly ellipsoid: Ellipsoid;
  /** Scale on the central meridian. */
  readonly scale: number;
  /** Easting of the central meridian, in metres. */
  readonly falseEastingM: number;
}

/** UTM on WGS 84. */
export const UTM_WGS84: TmGrid = { ellipsoid: WGS84, scale: 0.9996, falseEastingM: 500_000 };

/** UTM on ED50 (EPSG:23034 and EPSG:23035 in Greece); positions are degrees on ED50. */
export const UTM_ED50: TmGrid = {
  ellipsoid: INTERNATIONAL_1924,
  scale: 0.9996,
  falseEastingM: 500_000,
};

/** The Greek Grid TM87 (EPSG:2100), whose central meridian is 24 degrees east; positions are degrees on GGRS87. */
export const GREEK_GRID: TmGrid = { ellipsoid: GRS80, scale: 0.9996, falseEastingM: 500_000 };

/** Northing of the equator in the southern hemisphere, in metres. */
export const SOUTH_FALSE_NORTHING_M = 10_000_000;

/** A forced zone may be widened by one zone on each side (M1 plan 4.2). */
const MAX_LONGITUDE_DIFFERENCE_DEG = 6;

/** What rounding may add to the longitude that `tmInverse` finds for a position on the limit. */
const LIMIT_SLACK_DEG = 1e-9;

/** Grid coordinates beyond these are no position within reach: 6 degrees are 669 km on the equator, and the pole is 9,998 km from it. */
const MAX_EASTING_OFFSET_M = 1_000_000;
const MAX_NORTHING_OFFSET_M = 10_000_000;

/** UNITS: [0] sine, [1] cosine of the last angle. */
const trig = new Float64Array(2);

/**
 * UNITS: what `sumSeries` leaves, for the complex angle z = xi + i eta and the coefficients c:
 * [0], [1] real and imaginary part of the sum of c_j sin(2jz), radians;
 * [2], [3] the same of the sum of 2j c_j cos(2jz), which is the derivative of the first.
 */
const sums = new Float64Array(4);

/**
 * Sums Krüger's series and its derivative at z = `xi` + i `eta` into `sums`.
 *
 * DETERMINISM: one complex Clenshaw recurrence from one sine, cosine, sinh and cosh, so every term is
 * added in the same order. Test: see the module header.
 */
function sumSeries(coefficients: readonly number[], xi: number, eta: number): void {
  sinCos(2 * xi, trig);
  // SAFETY: `trig` has two elements and the index runs over the array, so `?? 0` never applies.
  const sine = trig[0] ?? 0;
  const cosine = trig[1] ?? 0;
  const sineH = sinh(2 * eta);
  const cosineH = cosh(2 * eta);
  const re = 2 * cosine * cosineH; // 2 cos(2z) = re + i im
  const im = -2 * sine * sineH;
  let aRe = 0; // the recurrence of the sum: b_j = c_j + 2 cos(2z) b_(j+1) - b_(j+2)
  let aIm = 0;
  let aRe2 = 0;
  let aIm2 = 0;
  let dRe = 0; // and of the derivative, over 2j c_j
  let dIm = 0;
  let dRe2 = 0;
  let dIm2 = 0;
  for (let j = coefficients.length; j > 0; j -= 1) {
    const c = coefficients[j - 1] ?? 0;
    const aReNext = re * aRe - im * aIm - aRe2 + c;
    const aImNext = re * aIm + im * aRe - aIm2;
    const dReNext = re * dRe - im * dIm - dRe2 + 2 * j * c;
    const dImNext = re * dIm + im * dRe - dIm2;
    aRe2 = aRe;
    aIm2 = aIm;
    dRe2 = dRe;
    dIm2 = dIm;
    aRe = aReNext;
    aIm = aImNext;
    dRe = dReNext;
    dIm = dImNext;
  }
  const sineRe = sine * cosineH; // sin(2z)
  const sineIm = cosine * sineH;
  sums[0] = sineRe * aRe - sineIm * aIm;
  sums[1] = sineRe * aIm + sineIm * aRe;
  sums[2] = 0.5 * (re * dRe - im * dIm) - dRe2;
  sums[3] = 0.5 * (re * dIm + im * dRe) - dIm2;
}

/**
 * Tangent of the conformal latitude from the tangent `tau` of the latitude.
 *
 * DETERMINISM: see the module header.
 */
function conformalTangent(ellipsoid: Ellipsoid, tau: number): number {
  const e = ellipsoid.eccentricity;
  const secant = sqrt(1 + tau * tau);
  const sigma = sinh(e * atanh((e * tau) / secant));
  return tau * sqrt(1 + sigma * sigma) - sigma * secant;
}

/** The scale that the ellipsoid adds at the latitude with the tangent `tau`, before the series. */
function latitudeScale(ellipsoid: Ellipsoid, tau: number): number {
  const secantSquared = 1 + tau * tau;
  // 1 - e^2 sin^2(lat), with sin^2 = tau^2 / (1 + tau^2)
  const w = 1 - (ellipsoid.eccentricitySquared * (tau * tau)) / secantSquared;
  return (sqrt(w * secantSquared) * ellipsoid.rectifyingRadiusM) / ellipsoid.semiMajorM;
}

/**
 * Projects a position whose longitude is `dLonDeg` from the central meridian. The caller has checked
 * the range: a latitude of -90 to 90 and a difference well below 90 degrees.
 *
 * UNITS: `out` is [0] easting in metres, [1] northing from the equator in metres, [2] convergence in
 * radians, [3] scale.
 *
 * DETERMINISM: see the module header.
 */
export function projectForward(
  grid: TmGrid,
  latDeg: number,
  dLonDeg: number,
  out: Float64Array,
): void {
  const { ellipsoid } = grid;
  sinCos(dLonDeg * RADIANS_PER_DEGREE, trig);
  // SAFETY: `trig` has two elements and `sums` four, so `?? 0` never applies.
  const sinLon = trig[0] ?? 0;
  const cosLon = trig[1] ?? 0;
  const tau = tan(latDeg * RADIANS_PER_DEGREE);
  const tauC = conformalTangent(ellipsoid, tau);
  const radius = sqrt(tauC * tauC + cosLon * cosLon);
  const xiC = atan2(tauC, cosLon);
  const etaC = asinh(sinLon / radius);
  sumSeries(ellipsoid.forwardSeries, xiC, etaC);
  const size = grid.scale * ellipsoid.rectifyingRadiusM;
  const p = 1 + (sums[2] ?? 0);
  const q = -(sums[3] ?? 0);
  out[0] = grid.falseEastingM + size * (etaC + (sums[1] ?? 0));
  out[1] = size * (xiC + (sums[0] ?? 0));
  out[2] = atan2(tauC * sinLon, sqrt(1 + tauC * tauC) * cosLon) + atan2(q, p);
  out[3] = (grid.scale * latitudeScale(ellipsoid, tau) * sqrt(p * p + q * q)) / radius;
}

/**
 * Finds the position of grid coordinates; the longitude is the difference from the central meridian.
 * The caller has checked the range: within 1,000 km of the central meridian and 10,000 km of the
 * equator, from which `northingM` counts, without a false northing.
 *
 * UNITS: `out` is [0] latitude in degrees, [1] longitude difference in degrees, [2] convergence in
 * radians, [3] scale.
 *
 * DETERMINISM: see the module header.
 */
export function projectInverse(
  grid: TmGrid,
  eastingM: number,
  northingM: number,
  out: Float64Array,
): void {
  const { ellipsoid } = grid;
  const size = grid.scale * ellipsoid.rectifyingRadiusM;
  const xi = northingM / size;
  const eta = (eastingM - grid.falseEastingM) / size;
  sumSeries(ellipsoid.inverseSeries, xi, eta);
  // SAFETY: `trig` has two elements and `sums` four, so `?? 0` never applies.
  const xiC = xi - (sums[0] ?? 0);
  const etaC = eta - (sums[1] ?? 0);
  const p = 1 - (sums[2] ?? 0);
  const q = -(sums[3] ?? 0);
  sinCos(xiC, trig);
  const sinXi = trig[0] ?? 0;
  const cosXi = trig[1] ?? 0;
  const sinhEta = sinh(etaC);
  const radius = sqrt(sinhEta * sinhEta + cosXi * cosXi);
  const tauC = sinXi / radius;
  // Newton's method on the tangent of the latitude (Karney 2011, equations 19 to 21): the start is
  // 0.7 % off at most and each step squares the error, so four steps end at the last bits.
  const e2 = ellipsoid.eccentricitySquared;
  let tau = tauC;
  for (let step = 0; step < 4; step += 1) {
    const reached = conformalTangent(ellipsoid, tau);
    tau +=
      ((tauC - reached) / sqrt(1 + reached * reached)) *
      ((1 + (1 - e2) * (tau * tau)) / ((1 - e2) * sqrt(1 + tau * tau)));
  }
  out[0] = atan(tau) * DEGREES_PER_RADIAN;
  out[1] = atan2(sinhEta, cosXi) * DEGREES_PER_RADIAN;
  out[2] = atan2(sinXi * sinhEta, cosXi * cosh(etaC)) + atan2(q, p);
  out[3] = (grid.scale * latitudeScale(ellipsoid, tau) * radius) / sqrt(p * p + q * q);
}

/**
 * Projects a position into the UTM grid with the central meridian `lon0Deg`: WGS 84, or the grid that
 * `grid` names with a position on its datum.
 *
 * @remarks
 * `south` adds the false northing of the southern hemisphere, 10,000,000 m. The caller owns `out`, which
 * has at least four elements and is unchanged unless the answer is `Ok`.
 *
 * UNITS: `out` is [0] easting in metres, [1] northing in metres, [2] grid convergence in radians, so that
 * true bearing = grid bearing + convergence, [3] point scale.
 *
 * DETERMINISM: see the module header.
 *
 * @returns `Range` for numbers that are no position; `OutOfZone` beyond 6 degrees from `lon0Deg`.
 */
export function tmForward(
  lon0Deg: number,
  south: boolean,
  latDeg: number,
  lonDeg: number,
  out: Float64Array,
  grid: TmGrid = UTM_WGS84,
): GeoStatus {
  if (!isPosition(latDeg, lonDeg)) return GeoStatus.Range;
  const dLonDeg = longitudeDifference(lon0Deg, lonDeg);
  if (abs(dLonDeg) > MAX_LONGITUDE_DIFFERENCE_DEG) return GeoStatus.OutOfZone;
  projectForward(grid, latDeg, dLonDeg, out);
  if (south) out[1] = (out[1] ?? 0) + SOUTH_FALSE_NORTHING_M; // SAFETY: element 1 was just written
  return GeoStatus.Ok;
}

/**
 * Finds the position of coordinates in the UTM grid with the central meridian `lon0Deg`: on WGS 84, or on
 * the datum of the grid that `grid` names.
 *
 * @remarks
 * `south` says that the northing holds the false northing of the southern hemisphere. The caller owns
 * `out`, which has at least four elements and holds a result only when the answer is `Ok`.
 *
 * UNITS: `out` is [0] latitude and [1] longitude in degrees, the longitude from -180 up to 180, [2] grid
 * convergence in radians, [3] point scale.
 *
 * DETERMINISM: see the module header.
 *
 * @returns `Range` for coordinates that no position near the zone has; `OutOfZone` beyond 6 degrees
 *   from `lon0Deg`.
 */
export function tmInverse(
  lon0Deg: number,
  south: boolean,
  eastingM: number,
  northingM: number,
  out: Float64Array,
  grid: TmGrid = UTM_WGS84,
): GeoStatus {
  const north = south ? northingM - SOUTH_FALSE_NORTHING_M : northingM;
  const isInReach =
    abs(eastingM - grid.falseEastingM) <= MAX_EASTING_OFFSET_M &&
    abs(north) <= MAX_NORTHING_OFFSET_M;
  if (!isInReach) return GeoStatus.Range;
  projectInverse(grid, eastingM, north, out);
  const dLonDeg = out[1] ?? 0; // SAFETY: element 1 was just written
  if (abs(dLonDeg) > MAX_LONGITUDE_DIFFERENCE_DEG + LIMIT_SLACK_DEG) return GeoStatus.OutOfZone;
  out[1] = normalizeLongitude(lon0Deg + dLonDeg);
  return GeoStatus.Ok;
}
