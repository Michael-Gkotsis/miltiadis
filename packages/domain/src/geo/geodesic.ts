/**
 * Distance and direction along the ellipsoid: Vincenty's inverse and direct formulas on WGS 84
 * (M1 plan 4.5).
 *
 * @remarks
 * Owns: `geodesicInverse` and `geodesicDirect`.
 * Does not own: grid distance and grid bearing (`bearing.ts`); the bearing brands; areas (`area.ts`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * Formulas: T. Vincenty, "Direct and inverse solutions of geodesics on the ellipsoid with application of
 * nested equations", Survey Review 176 (1975). Up to 200 km the distance is within 0.01 mm of
 * GeographicLib's. Test: `reference.golden.test.ts`.
 *
 * DETERMINISM: `+ - * /`, `sqrt`, `abs` and `det-math` in one fixed order. Both loops end when a step
 * is below 10^-14 radian; every operation gives the same bits everywhere, so the same input takes the same
 * number of steps. Test: `geo.golden.test.ts`.
 */
import { err, ok, type Result } from '../core/result.ts';
import { atan, atan2 } from '../det-math/atan.ts';
import { abs, sqrt } from '../det-math/exact.ts';
import { cos, sin, tan } from '../det-math/trig.ts';
import { radiansOf, trueBearingFromRadians, type TrueBearing } from './bearing.ts';
import { WGS84 } from './ellipsoid.ts';
import {
  DEGREES_PER_RADIAN,
  isPosition,
  longitudeDifference,
  normalizeLongitude,
  RADIANS_PER_DEGREE,
  type Geodetic,
  type GeoError,
} from './geodetic.ts';

/** The shortest line between two positions. */
export interface GeodesicLine {
  /** Length on the ellipsoid, in metres. */
  readonly distanceM: number;
  /** Direction of the line where it starts. */
  readonly initial: TrueBearing;
  /** Direction of the line where it ends, going on; not the way back. */
  readonly final: TrueBearing;
}

const PI = 3.141592653589793;

/**
 * A step below this many radians is the last one: 0.00006 mm. The result comes from the values before
 * the step, so a wider limit would show in the bearing of a short line.
 */
const LAST_STEP = 1e-14;
const MAX_STEPS = 30;

/** Half the way round the Earth is 20,004 km: a longer line is not the shortest one. */
const MAX_DISTANCE_M = 20_000_000;

const { flattening: F, semiMinorM: B } = WGS84;

/** The square of the second eccentricity, (a^2 - b^2) / b^2. */
const SECOND_ECCENTRICITY_SQUARED = WGS84.eccentricitySquared / (1 - WGS84.eccentricitySquared);

/** Vincenty's A, equation 3, from u^2. */
const lengthFactor = (u2: number): number =>
  1 + (u2 / 16384) * (4096 + u2 * (-768 + u2 * (320 - 175 * u2)));

/**
 * What the ellipsoid adds to the arc `sigma` on the sphere: Vincenty's equations 4 and 6.
 *
 * DETERMINISM: see the module header.
 */
function arcCorrection(u2: number, sinS: number, cosS: number, cos2M: number): number {
  const b = (u2 / 1024) * (256 + u2 * (-128 + u2 * (74 - 47 * u2)));
  const inner =
    cosS * (-1 + 2 * cos2M * cos2M) -
    (b / 6) * cos2M * (-3 + 4 * sinS * sinS) * (-3 + 4 * cos2M * cos2M);
  return b * sinS * (cos2M + (b / 4) * inner);
}

/**
 * The longitude on the sphere minus the longitude on the ellipsoid: Vincenty's equations 10 and 11.
 *
 * DETERMINISM: see the module header.
 */
function longitudeCorrection(
  sinA: number,
  cosSqA: number,
  sigma: number,
  sinS: number,
  cosS: number,
  cos2M: number,
): number {
  const c = (F / 16) * cosSqA * (4 + F * (4 - 3 * cosSqA));
  const arc = sigma + c * sinS * (cos2M + c * cosS * (-1 + 2 * cos2M * cos2M));
  return (1 - c) * F * sinA * arc;
}

/**
 * The length and the two directions of the shortest line from `a` to `b`. Equal points give the
 * distance 0 and the bearings 0.
 *
 * DETERMINISM: see the module header.
 *
 * @returns `geo.range` for numbers that are no position; `geo.no-convergence` for two points almost
 *   opposite on the globe, where the formula has no answer.
 */
export function geodesicInverse(a: Geodetic, b: Geodetic): Result<GeodesicLine, GeoError> {
  if (!isPosition(a.latDeg, a.lonDeg) || !isPosition(b.latDeg, b.lonDeg)) {
    return err({ code: 'geo.range' });
  }
  const tanU1 = (1 - F) * tan(a.latDeg * RADIANS_PER_DEGREE);
  const cosU1 = 1 / sqrt(1 + tanU1 * tanU1);
  const sinU1 = tanU1 * cosU1;
  const tanU2 = (1 - F) * tan(b.latDeg * RADIANS_PER_DEGREE);
  const cosU2 = 1 / sqrt(1 + tanU2 * tanU2);
  const sinU2 = tanU2 * cosU2;
  const difference = longitudeDifference(a.lonDeg, b.lonDeg) * RADIANS_PER_DEGREE;

  let lambda = difference;
  for (let step = 0; step < MAX_STEPS; step += 1) {
    const sinL = sin(lambda);
    const cosL = cos(lambda);
    const east = cosU2 * sinL;
    const north = cosU1 * sinU2 - sinU1 * cosU2 * cosL;
    const sinS = sqrt(east * east + north * north);
    const cosS = sinU1 * sinU2 + cosU1 * cosU2 * cosL;
    if (sinS === 0) {
      if (cosS < 0) break; // exactly opposite
      const zero = trueBearingFromRadians(0);
      return ok({ distanceM: 0, initial: zero, final: zero });
    }
    const sigma = atan2(sinS, cosS);
    const sinA = (cosU1 * cosU2 * sinL) / sinS;
    const cosSqA = 1 - sinA * sinA;
    const cos2M = cosSqA === 0 ? 0 : cosS - (2 * sinU1 * sinU2) / cosSqA; // 0: along the equator
    const next = difference + longitudeCorrection(sinA, cosSqA, sigma, sinS, cosS, cos2M);
    if (abs(next) > PI) break;
    const change = abs(next - lambda);
    lambda = next;
    if (change >= LAST_STEP) continue;
    const u2 = cosSqA * SECOND_ECCENTRICITY_SQUARED;
    const distanceM = B * lengthFactor(u2) * (sigma - arcCorrection(u2, sinS, cosS, cos2M));
    const initial = trueBearingFromRadians(atan2(east, north));
    const final = trueBearingFromRadians(atan2(cosU1 * sinL, cosU1 * sinU2 * cosL - sinU1 * cosU2));
    return ok({ distanceM, initial, final });
  }
  return err({ code: 'geo.no-convergence' });
}

/**
 * The end of a line of `distanceM` metres that starts at `a` in the direction `bearing`.
 *
 * DETERMINISM: see the module header.
 *
 * @returns `geo.range` for numbers that are no position, and for a distance below 0 or above 20,000 km.
 */
export function geodesicDirect(
  a: Geodetic,
  bearing: TrueBearing,
  distanceM: number,
): Result<Geodetic, GeoError> {
  const isLength = distanceM >= 0 && distanceM <= MAX_DISTANCE_M;
  if (!isPosition(a.latDeg, a.lonDeg) || !isLength) return err({ code: 'geo.range' });
  const sin1 = sin(radiansOf(bearing));
  const cos1 = cos(radiansOf(bearing));
  const tanU1 = (1 - F) * tan(a.latDeg * RADIANS_PER_DEGREE);
  const cosU1 = 1 / sqrt(1 + tanU1 * tanU1);
  const sinU1 = tanU1 * cosU1;
  const sigma1 = atan2(tanU1, cos1);
  const sinA = cosU1 * sin1;
  const cosSqA = 1 - sinA * sinA;
  const u2 = cosSqA * SECOND_ECCENTRICITY_SQUARED;
  const arc = distanceM / (B * lengthFactor(u2));

  // The correction is a few thousandths of the arc and each step is as much closer, so a few steps do.
  let sigma = arc;
  let change = 1;
  for (let step = 0; step < MAX_STEPS && change >= LAST_STEP; step += 1) {
    const next = arc + arcCorrection(u2, sin(sigma), cos(sigma), cos(2 * sigma1 + sigma));
    change = abs(next - sigma);
    sigma = next;
  }
  const sinS = sin(sigma);
  const cosS = cos(sigma);
  const cos2M = cos(2 * sigma1 + sigma);
  const across = sinU1 * sinS - cosU1 * cosS * cos1;
  const latitude = atan(
    (sinU1 * cosS + cosU1 * sinS * cos1) / ((1 - F) * sqrt(sinA * sinA + across * across)),
  );
  const lambda = atan2(sinS * sin1, cosU1 * cosS - sinU1 * sinS * cos1);
  const turned = lambda - longitudeCorrection(sinA, cosSqA, sigma, sinS, cosS, cos2M);
  return ok({
    latDeg: latitude * DEGREES_PER_RADIAN,
    lonDeg: normalizeLongitude(normalizeLongitude(a.lonDeg) + turned * DEGREES_PER_RADIAN),
  });
}
