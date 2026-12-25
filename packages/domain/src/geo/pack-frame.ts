/**
 * The frame of a terrain pack: its working grid in one forced UTM zone (M1 plan 4.4, 7.1).
 *
 * @remarks
 * Owns: `PackFrame`, positions to grid millimetres and back, the WGS 84 box around a frame, and how its
 * grid differs from true ground (the plane fit of the convergence, the largest scale error).
 * Does not own: the manifest that stores these (`../schemas/pack-manifest.ts`) or its rules
 * (`../formats/pack-manifest.ts`); the grid that people read, which is that of the true zone (`mgrs.ts`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * UNITS: grid coordinates are millimetres east and north of the south-west corner of the frame.
 * Metres are rounded once, to the nearest millimetre with halves upwards. A millimetre is about one unit
 * of 10^-8 degrees, so a position in those units comes back from the grid at most one unit away on each
 * axis, not always the same.
 *
 * INVARIANT: grid millimetres fit an int32. A frame is at most 100 km wide and high, which the manifest
 * schema refuses as data, and a position whose millimetres do not fit is `OutOfZone`.
 *
 * DETERMINISM: `det-math`, one rounding, then integers. Test: `geo.golden.test.ts`.
 */
import { err, ok, type Result } from '../core/result.ts';
import { abs, ceil, floor, max, min, round } from '../det-math/exact.ts';
import type { PackManifest } from '../schemas/pack-manifest-v3.ts';
import { DEGREES_PER_RADIAN, type GeoError } from './geodetic.ts';
import { GeoStatus, tmForward, tmInverse, UTM_WGS84 } from './transverse-mercator.ts';
import { centralMeridianOf, utmZone, type UtmZone } from './utm.ts';

/** The rectangle of a pack in its working zone, whichever zones its ground lies in. */
export interface PackFrame {
  readonly utmZone: UtmZone;
  readonly hemisphere: 'N' | 'S';
  /** The south-west corner, in metres. */
  readonly originEastingM: number;
  readonly originNorthingM: number;
  readonly widthM: number;
  readonly heightM: number;
}

const INT32_MAX = 2_147_483_647;

/** Points on each side of the lattice of the fit. */
const LATTICE = 9;

/** UNITS: the layouts of `tmForward` and `tmInverse`. */
const scratch = new Float64Array(4);

/** The code of a status that is not `Ok`. */
const codeOf = (status: GeoStatus): GeoError['code'] =>
  status === GeoStatus.Range ? 'geo.range' : 'geo.out-of-zone';

/** The frame that a parsed manifest describes. */
export const packFrameOf = (m: Pick<PackManifest, 'frame'>): PackFrame => ({
  ...m.frame,
  utmZone: utmZone(m.frame.utmZone),
});

/**
 * Finds the grid millimetres of a position, which may lie outside the frame.
 *
 * @remarks
 * The caller owns `out`, which is unchanged unless the answer is `Ok`.
 *
 * UNITS: `out` is [0] millimetres east and [1] north of the south-west corner.
 *
 * DETERMINISM: see the module header.
 *
 * @returns `Range` for numbers that are no position; `OutOfZone` more than 6 degrees from the central
 *   meridian of the frame's zone, or more than 2,147 km from the frame.
 */
export function gridMmFromGeodetic(
  f: PackFrame,
  latDeg: number,
  lonDeg: number,
  out: Int32Array,
): GeoStatus {
  const south = f.hemisphere === 'S';
  const status = tmForward(centralMeridianOf(f.utmZone), south, latDeg, lonDeg, scratch);
  if (status !== GeoStatus.Ok) return status;
  // SAFETY: `scratch` has four elements, so `?? 0` never applies.
  const x = round(((scratch[0] ?? 0) - f.originEastingM) * 1000);
  const y = round(((scratch[1] ?? 0) - f.originNorthingM) * 1000);
  if (abs(x) > INT32_MAX || abs(y) > INT32_MAX) return GeoStatus.OutOfZone;
  out[0] = x;
  out[1] = y;
  return GeoStatus.Ok;
}

/**
 * Finds the position of grid millimetres, which may lie outside the frame.
 *
 * @remarks
 * The caller owns `out`, which is unchanged unless the answer is `Ok`.
 *
 * UNITS: `out` is [0] latitude and [1] longitude in degrees, the longitude from -180 up to 180.
 *
 * DETERMINISM: see the module header.
 *
 * @returns `Range` and `OutOfZone` as `tmInverse`.
 */
export function geodeticFromGridMm(
  f: PackFrame,
  xMm: number,
  yMm: number,
  out: Float64Array,
): GeoStatus {
  const easting = f.originEastingM + xMm / 1000;
  const northing = f.originNorthingM + yMm / 1000;
  const south = f.hemisphere === 'S';
  const status = tmInverse(centralMeridianOf(f.utmZone), south, easting, northing, scratch);
  if (status !== GeoStatus.Ok) return status;
  // SAFETY: `scratch` has four elements, so `?? 0` never applies.
  out[0] = scratch[0] ?? 0;
  out[1] = scratch[1] ?? 0;
  return GeoStatus.Ok;
}

/**
 * The WGS 84 box around a frame, in degrees times 10^7, rounded outwards.
 *
 * @remarks
 * A line of equal northing bends towards the pole at the central meridian, 160 m on 100 km at latitude 39,
 * so the box holds the points where the edges cross that meridian besides the four corners. Around a frame
 * on both sides of 180 degrees the box spans every longitude.
 *
 * DETERMINISM: see the module header.
 *
 * @returns `geo.range` or `geo.out-of-zone` for a frame that does not lie within 6 degrees of the central
 *   meridian of its zone.
 */
export function frameExtentE7(f: PackFrame): Result<PackManifest['extentE7'], GeoError> {
  const widthMm = f.widthM * 1000;
  const toMeridianMm = (UTM_WGS84.falseEastingM - f.originEastingM) * 1000;
  const across = [0, widthMm];
  if (toMeridianMm > 0 && toMeridianMm < widthMm) across.push(toMeridianMm);
  const point = new Float64Array(2);
  const box = { minLonE7: Infinity, minLatE7: Infinity, maxLonE7: -Infinity, maxLatE7: -Infinity };
  for (const xMm of across) {
    for (const yMm of [0, f.heightM * 1000]) {
      const status = geodeticFromGridMm(f, xMm, yMm, point);
      if (status !== GeoStatus.Ok) return err({ code: codeOf(status) });
      // SAFETY: `point` has two elements, so `?? 0` never applies.
      const latE7 = (point[0] ?? 0) * 1e7;
      const lonE7 = (point[1] ?? 0) * 1e7;
      box.minLatE7 = min(box.minLatE7, floor(latE7));
      box.maxLatE7 = max(box.maxLatE7, ceil(latE7));
      box.minLonE7 = min(box.minLonE7, floor(lonE7));
      box.maxLonE7 = max(box.maxLonE7, ceil(lonE7));
    }
  }
  return ok(box);
}

/**
 * How the grid of a frame differs from true ground, as the manifest stores it.
 *
 * @remarks
 * The convergence is the least-squares plane over 9 by 9 points, in whole micro-degrees at the south-west
 * corner and per kilometre; `maxFitError` is the largest residual of the rounded plane on those points, and
 * `maxScaleErrorPpm` the largest difference of the scale from 1. Both are rounded up.
 *
 * DETERMINISM: see the module header; the sums run row by row from the south-west corner.
 *
 * @returns `geo.range` or `geo.out-of-zone` as `frameExtentE7`.
 */
export function frameGrid(f: PackFrame): Result<PackManifest['grid'], GeoError> {
  const south = f.hemisphere === 'S';
  const lon0Deg = centralMeridianOf(f.utmZone);
  const values: { readonly i: number; readonly j: number; readonly gamma: number }[] = [];
  const middle = (LATTICE - 1) / 2;
  let sum = 0;
  let sumEast = 0;
  let sumNorth = 0;
  let scaleError = 0;
  for (let j = 0; j < LATTICE; j += 1) {
    for (let i = 0; i < LATTICE; i += 1) {
      const easting = f.originEastingM + (f.widthM * i) / (LATTICE - 1);
      const northing = f.originNorthingM + (f.heightM * j) / (LATTICE - 1);
      const status = tmInverse(lon0Deg, south, easting, northing, scratch);
      if (status !== GeoStatus.Ok) return err({ code: codeOf(status) });
      // SAFETY: `scratch` has four elements, so `?? 0` never applies.
      const gamma = (scratch[2] ?? 0) * DEGREES_PER_RADIAN * 1e6;
      scaleError = max(scaleError, abs((scratch[3] ?? 0) - 1));
      sum += gamma;
      sumEast += (i - middle) * gamma;
      sumNorth += (j - middle) * gamma;
      values.push({ i, j, gamma });
    }
  }
  // On a regular lattice the three sums of the least squares are independent. 540 is the sum of
  // (i - 4)^2 over its 81 points: 9 x 60.
  const eastPerStep = sumEast / 540;
  const northPerStep = sumNorth / 540;
  const stepEastKm = f.widthM / 1000 / (LATTICE - 1);
  const stepNorthKm = f.heightM / 1000 / (LATTICE - 1);
  const c0 = round(sum / 81 - middle * (eastPerStep + northPerStep));
  const cE = round(eastPerStep / stepEastKm);
  const cN = round(northPerStep / stepNorthKm);
  const residuals = values.map(({ i, j, gamma }) =>
    abs(c0 + cE * i * stepEastKm + cN * j * stepNorthKm - gamma),
  );
  return ok({
    maxScaleErrorPpm: ceil(scaleError * 1e6),
    convergence: { c0, cE, cN, maxFitError: ceil(max(...residuals)) },
  });
}
