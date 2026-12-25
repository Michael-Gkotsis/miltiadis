/**
 * The shape of a finished drawing: its lines, legs and points, and how each change leaves it.
 *
 * @remarks
 * Owns: adding legs at any point, taking one out, putting a point into a leg or taking it out, moving a
 * point and finding the nearest one.
 * Does not own: keeping the drawings (`../model/measure-session.ts`) or what lies under the pointer in
 * pixels (`under-pointer.ts`).
 * Runs in: Electron renderer, without the DOM.
 *
 * A point is named by its place: where a line branches off, both lines have the same place, so a
 * move takes both along.
 */
import type { Geodetic } from '@miltiadis/domain';
import { isPath } from '../model/kinds.ts';
import type { Bend, Measurement } from '../model/measurement.ts';

export const isSamePlace = (a: Geodetic | undefined, b: Geodetic | undefined): boolean =>
  a !== undefined && a.latDeg === b?.latDeg && a.lonDeg === b.lonDeg;

/** A point of a drawing. */
export interface PointOf {
  readonly id: number;
  readonly at: Geodetic;
}

export interface Leg {
  readonly a: Geodetic;
  readonly b: Geodetic;
}

export const pathsOf = ({
  points,
  branches,
}: Pick<Measurement, 'points' | 'branches'>): readonly [
  readonly Geodetic[],
  ...(readonly Geodetic[])[],
] => [points, ...branches];

/** The legs of a line, path after path; no other kind has any. */
export function legsOf(measurement: Measurement): readonly Leg[] {
  if (!isPath(measurement.kind)) return [];
  return pathsOf(measurement).flatMap((path) =>
    path.slice(1).flatMap((b, i) => {
      const a = path[i];
      return a === undefined ? [] : [{ a, b }];
    }),
  );
}

/** `measurement` with `line`, which begins at one of its points: longer at an end, else a branch. */
export function grown(measurement: Measurement, line: readonly Geodetic[]): Measurement {
  const ending = pathsOf(measurement).findIndex((path) => isSamePlace(path.at(-1), line[0]));
  if (ending === -1) return { ...measurement, branches: [...measurement.branches, line] };
  const [points, ...branches] = pathsOf(measurement);
  const more = line.slice(1);
  if (ending === 0) return { ...measurement, points: [...points, ...more] };
  return {
    ...measurement,
    branches: branches.map((path, i) => (i === ending - 1 ? [...path, ...more] : path)),
  };
}

/** `measurement` without its leg number `leg`, which may part a line in two; `null` if none is left. */
export function withoutLeg(measurement: Measurement, leg: number): Measurement | null {
  let first = 0;
  const left = pathsOf(measurement).flatMap((path) => {
    const at = leg - first;
    first += path.length - 1;
    if (at < 0 || at >= path.length - 1) return [path];
    return [path.slice(0, at + 1), path.slice(at + 1)].filter((part) => part.length >= 2);
  });
  const [points, ...branches] = left;
  if (points === undefined) return null;
  const gone = legsOf(measurement)[leg];
  const parted = gone === undefined ? measurement : withBend(measurement, gone, null);
  return { ...parted, points, branches };
}

/** `measurement` with a point at `at` in its leg number `leg`, which becomes two. */
export function withPoint(measurement: Measurement, leg: number, at: Geodetic): Measurement {
  let first = 0;
  const [points, ...branches] = pathsOf(measurement).map((path) => {
    const before = leg - first;
    first += path.length - 1;
    if (before < 0 || before >= path.length - 1) return path;
    return [...path.slice(0, before + 1), at, ...path.slice(before + 1)];
  });
  return { ...measurement, points: points ?? measurement.points, branches };
}

/**
 * `measurement` without the point at `at`, whose two legs become one; bent through that place if one of
 * them was bent. `null` where the point is an end, or where lines meet.
 */
export function withoutPoint(measurement: Measurement, at: Geodetic): Measurement | null {
  if (!isPath(measurement.kind)) return null;
  const all = pathsOf(measurement);
  if (all.flat().filter((point) => isSamePlace(point, at)).length !== 1) return null;
  const path = all.find((each) => each.slice(1, -1).some((point) => isSamePlace(point, at)));
  const i = path?.findIndex((point) => isSamePlace(point, at)) ?? 0;
  const [a, b] = [path?.[i - 1], path?.[i + 1]];
  if (a === undefined || b === undefined || isSamePlace(a, b)) return null;
  const without = (points: readonly Geodetic[]) =>
    points.filter((point) => !isSamePlace(point, at));
  const bends = measurement.bends.filter(
    (bend) => !isSamePlace(bend.a, at) && !isSamePlace(bend.b, at),
  );
  const left = {
    ...{ ...measurement, bends },
    ...{ points: without(measurement.points), branches: measurement.branches.map(without) },
  };
  return bends.length === measurement.bends.length ? left : withBend(left, { a, b }, at);
}

/** `bend` after one end of its leg moved: it goes half as far, and so keeps its form. */
function bendMoved(bend: Bend, from: Geodetic, to: Geodetic): Bend {
  const { a, b, via } = bend;
  const [isA, isB] = [isSamePlace(a, from), isSamePlace(b, from)];
  if (!isA && !isB) return bend;
  return {
    a: isA ? to : a,
    b: isB ? to : b,
    via: {
      latDeg: via.latDeg + (to.latDeg - from.latDeg) / 2,
      lonDeg: via.lonDeg + (to.lonDeg - from.lonDeg) / 2,
    },
  };
}

/** `measurement` with the leg from `a` to `b` bent through `via`, or straightened for `null`. */
export function withBend(
  measurement: Measurement,
  { a, b }: Leg,
  via: Geodetic | null,
): Measurement {
  const others = measurement.bends.filter(
    (bend) => !isSamePlace(bend.a, a) || !isSamePlace(bend.b, b),
  );
  return { ...measurement, bends: via === null ? others : [...others, { a, b, via }] };
}

/**
 * `measurement` with the point at `from` moved to `to`. Unchanged where that would leave a leg of no
 * length or, in anything but a distance, two points in one place.
 */
export function withMoved(measurement: Measurement, from: Geodetic, to: Geodetic): Measurement {
  const paths = pathsOf(measurement);
  const isRefused = paths.some((path) =>
    path.some((point, i) => {
      if (!isSamePlace(point, to)) return false;
      if (!isPath(measurement.kind)) return true;
      return isSamePlace(path[i - 1], from) || isSamePlace(path[i + 1], from);
    }),
  );
  if (isRefused || isSamePlace(from, to)) return measurement;
  const move = (path: readonly Geodetic[]) =>
    path.map((point) => (isSamePlace(point, from) ? to : point));
  return {
    ...measurement,
    bends: measurement.bends.map((bend) => bendMoved(bend, from, to)),
    points: move(measurement.points),
    branches: measurement.branches.map(move),
  };
}

/** The point of `measurements` nearest to `at`; of two as near, that of the earlier in the list. */
export function nearestPoint(
  measurements: readonly Measurement[],
  at: Geodetic,
): PointOf | undefined {
  // Flat ground does to tell near from far, and holds for a tilted map too.
  const east = Math.cos((at.latDeg * Math.PI) / 180);
  let found: PointOf | undefined;
  let least = Infinity;
  for (const measurement of measurements) {
    for (const point of pathsOf(measurement).flat()) {
      const away = Math.hypot((point.lonDeg - at.lonDeg) * east, point.latDeg - at.latDeg);
      if (away >= least) continue;
      least = away;
      found = { id: measurement.id, at: point };
    }
  }
  return found;
}
