/**
 * The figures of a measurement (M1 plan 4.5 to 4.7).
 *
 * @remarks
 * Owns: the length of a line of points on the ellipsoid and on the grid, the bearing of a leg from
 * the chosen north and the decimal year that the magnetic model is asked for.
 * Does not own: the geodesy (`@miltiadis/domain`) or the words of a readout (`readout.ts`).
 * Runs in: Electron renderer.
 */
import {
  bearingToMils,
  bearingToWholeDegrees,
  geodesicInverse,
  gridBearing,
  magneticFromTrue,
  utmFromGeodetic,
  wmmDeclination,
  type Geodetic,
} from '@miltiadis/domain';
import type { BearingReference } from '@/shared/config/index.ts';

/** A grid distance is said when it differs by this much or more. */
const GRID_DIFFERENCE_M = 0.5;

export interface Distance {
  /** Along the ellipsoid: the figure that is shown. */
  readonly geodesicM: number;
  /** Across the grid, when that differs by 0.5 m or more; `null` otherwise. */
  readonly gridM: number | null;
}

/** The straight line on the grid, in the zone of where it starts. */
function acrossGrid(a: Geodetic, b: Geodetic): number | null {
  const from = utmFromGeodetic(a);
  if (!from.ok) return null;
  const to = utmFromGeodetic(b, from.value.zone);
  if (!to.ok) return null;
  return Math.hypot(
    to.value.eastingM - from.value.eastingM,
    to.value.northingM - from.value.northingM,
  );
}

/** The length of the legs from each point to the next. */
export function distanceOf(points: readonly Geodetic[]): Distance {
  let geodesicM = 0;
  let gridM: number | null = 0;
  let a: Geodetic | undefined;
  for (const b of points) {
    if (a !== undefined) {
      const line = geodesicInverse(a, b);
      if (line.ok) geodesicM += line.value.distanceM;
      const leg = acrossGrid(a, b);
      gridM = gridM === null || leg === null ? null : gridM + leg;
    }
    a = b;
  }
  const isSaid = gridM !== null && Math.abs(gridM - geodesicM) >= GRID_DIFFERENCE_M;
  return { geodesicM, gridM: isSaid ? gridM : null };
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

/** The bearing of the leg from `a` to `b`, from the north of `reference`; `null` where it has none. */
export function bearingOf(
  a: Geodetic,
  b: Geodetic,
  reference: BearingReference,
  decimalYear: number,
): Bearing | null {
  const line = geodesicInverse(a, b);
  if (!line.ok || line.value.distanceM === 0) return null;
  let value: Parameters<typeof bearingToMils>[0] = line.value.initial;
  let isOutOfDate = false;
  if (reference === 'grid') {
    const onGrid = gridBearing(a, b);
    if (!onGrid.ok) return null;
    value = onGrid.value;
  } else if (reference === 'magnetic') {
    const { declination, outsideValidity } = wmmDeclination(a, 0, decimalYear);
    value = magneticFromTrue(line.value.initial, declination);
    isOutOfDate = outsideValidity;
  }
  return {
    degrees: bearingToWholeDegrees(value),
    mils: bearingToMils(value),
    reference,
    isOutOfDate,
  };
}
