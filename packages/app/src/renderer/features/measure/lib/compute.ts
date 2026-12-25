/**
 * The figures of a measurement (M1 plan 4.5 to 4.7).
 *
 * @remarks
 * Owns: the length of a line of points on the ellipsoid and on the grid of the chosen reference system
 * (`referenceGridLeg`).
 * Does not own: the geodesy (`@miltiadis/domain`), bearings (`shared/lib/bearing.ts`) or the words of a
 * readout (`readout.ts`).
 * Runs in: Electron renderer.
 */
import {
  geodesicInverse,
  referenceGridLeg,
  type Geodetic,
  type ReferenceSystemId,
} from '@miltiadis/domain';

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
