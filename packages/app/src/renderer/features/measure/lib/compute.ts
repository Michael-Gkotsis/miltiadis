/**
 * The figures of a measurement (M1 plan 4.5 to 4.7).
 *
 * @remarks
 * Owns: the length of a line of points on the ellipsoid and on the grid, the bearing of a leg from
 * the chosen north and the decimal year that the magnetic model is asked for. The grid is that of the
 * chosen reference system (`referenceGridLeg`), so grid north follows the setting.
 * Does not own: the geodesy (`@miltiadis/domain`) or the words of a readout (`readout.ts`).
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
import type { BearingReference } from '@/shared/config/index.ts';

/** A grid distance is said when it differs by this much or more. */
const GRID_DIFFERENCE_M = 0.5;

export interface Distance {
  /** Along the ellipsoid: the figure that is shown. */
  readonly geodesicM: number;
  /** Across the grid, when that differs by 0.5 m or more; `null` otherwise. */
  readonly gridM: number | null;
}

/** The length of all legs of `paths`, from each point to the next; `system` says whose grid. */
export function distanceOf(
  paths: readonly (readonly Geodetic[])[],
  system: ReferenceSystemId,
): Distance {
  return distanceSaid(paths.map((path) => lengthsOf(path, system)));
}

/** The same of the legs of a course, which have many points and mostly stay as they are. */
export function distanceOfCourse(
  legs: readonly (readonly Geodetic[])[],
  system: ReferenceSystemId,
): Distance {
  return distanceSaid(
    legs.map((leg) => {
      const known = lengths.get(leg) ?? {};
      const found = known[system] ?? lengthsOf(leg, system);
      lengths.set(leg, { ...known, [system]: found });
      return found;
    }),
  );
}

/** The lengths of the legs of courses: only the leg under the pointer is measured at each movement. */
const lengths = new WeakMap<readonly Geodetic[], Partial<Record<ReferenceSystemId, Distance>>>();

function lengthsOf(path: readonly Geodetic[], system: ReferenceSystemId): Distance {
  let geodesicM = 0;
  let gridM: number | null = 0;
  let a: Geodetic | undefined;
  for (const b of path) {
    if (a !== undefined) {
      const line = geodesicInverse(a, b);
      if (line.ok) geodesicM += line.value.distanceM;
      const leg = referenceGridLeg(system, a, b);
      gridM = gridM === null || !leg.ok ? null : gridM + leg.value.distanceM;
    }
    a = b;
  }
  return { geodesicM, gridM };
}

/** The sum, with the length on the grid only where it is worth saying. */
function distanceSaid(parts: readonly Distance[]): Distance {
  let geodesicM = 0;
  let gridM: number | null = 0;
  for (const part of parts) {
    geodesicM += part.geodesicM;
    gridM = gridM === null || part.gridM === null ? null : gridM + part.gridM;
  }
  const isSaid = gridM !== null && Math.abs(gridM - geodesicM) >= GRID_DIFFERENCE_M;
  return { geodesicM, gridM: isSaid ? gridM : null };
}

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
