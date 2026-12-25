/**
 * The bearing from one place to another, from the north that was chosen (M1 plan 4.6).
 *
 * @remarks
 * Owns: the bearing of a leg from grid, true or magnetic north, and the decimal year that the magnetic
 * model is asked for. Grid north is that of the chosen reference system.
 * Does not own: the geodesy (`@miltiadis/domain`) or the words of a readout.
 * Runs in: Electron renderer.
 */
import {
  bearingToMils,
  bearingToWholeDegrees,
  geodesicInverse,
  magneticFromTrue,
  referenceGridLeg,
  wmmDeclination,
  type Geodetic,
  type ReferenceSystemId,
  type TrueBearing,
} from '@miltiadis/domain';
import type { BearingReference } from '../config/index.ts';

/** Which north a bearing counts from: grid north is that of `system`, and the magnetic one of the date. */
export interface North {
  readonly reference: BearingReference;
  readonly system: ReferenceSystemId;
  readonly decimalYear: number;
}

type AnyBearing = Parameters<typeof bearingToMils>[0];

interface Direction {
  readonly value: AnyBearing;
  readonly initial: TrueBearing;
  readonly distanceM: number;
  /** True for a magnetic bearing of a date that the model was not made for. */
  readonly isOutOfDate: boolean;
}

export interface Bearing {
  /** Whole degrees, 0 to 359, and mils, 0 to 6399. */
  readonly degrees: number;
  readonly mils: number;
  readonly reference: BearingReference;
  /** True for a magnetic bearing of a date that the model was not made for. */
  readonly isOutOfDate: boolean;
}

/** The years that have passed at `date`, with the part of the running year. */
export function decimalYearOf(date: Date): number {
  const year = date.getUTCFullYear();
  const start = Date.UTC(year, 0, 1);
  return year + (date.getTime() - start) / (Date.UTC(year + 1, 0, 1) - start);
}

/**
 * The direction from `a` to `b` in the units of the bearings, from the chosen north and from true north;
 * `null` where it has none.
 */
export function directionOf(
  a: Geodetic,
  b: Geodetic,
  { reference, system, decimalYear }: North,
): Direction | null {
  const line = geodesicInverse(a, b);
  if (!line.ok || line.value.distanceM === 0) return null;
  let value: AnyBearing = line.value.initial;
  let isOutOfDate = false;
  if (reference === 'grid') {
    const onGrid = referenceGridLeg(system, a, b);
    if (!onGrid.ok) return null;
    value = onGrid.value.bearing;
  } else if (reference === 'magnetic') {
    const { declination, outsideValidity } = wmmDeclination(a, 0, decimalYear);
    value = magneticFromTrue(line.value.initial, declination);
    isOutOfDate = outsideValidity;
  }
  const { initial, distanceM } = line.value;
  return { value, initial, distanceM, isOutOfDate };
}

/** The bearing of the leg from `a` to `b`; `null` where it has none. */
export function bearingOf(a: Geodetic, b: Geodetic, north: North): Bearing | null {
  const direction = directionOf(a, b, north);
  if (direction === null) return null;
  const { value, isOutOfDate } = direction;
  const { reference } = north;
  return {
    degrees: bearingToWholeDegrees(value),
    mils: bearingToMils(value),
    reference,
    isOutOfDate,
  };
}
