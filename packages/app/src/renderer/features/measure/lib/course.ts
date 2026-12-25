/**
 * The course of a distance: where its line runs between the points, by its shape (M1 plan 8).
 *
 * @remarks
 * Owns: the smooth curve through the points, the leg bent by hand, the course along roads as it was
 * found, and a point put on the course of a leg.
 * Does not own: finding the roads (`roads/`) or the points themselves (`shape.ts`).
 * Runs in: Electron renderer, without the DOM.
 *
 * INVARIANT: the planner's own points are never changed by a shape, so going from one shape to another
 * and back loses nothing. The legs of a course follow each other without a gap.
 *
 * The curve is a centripetal Catmull-Rom spline: it passes through every point and makes no loop
 * between two of them (Yuksel, Schaefer, Keyser, 2011). It is worked out on flat ground, which over a
 * leg differs from the ellipsoid by less than a curve drawn by hand means.
 */
import type { Geodetic } from '@miltiadis/domain';
import { isEdge } from '../model/kinds.ts';
import type { Measurement } from '../model/measurement.ts';
import { isSamePlace, legsOf, withBend, withPoint, type Leg } from './shape.ts';

/** What decides a course; a line that is still being drawn has it too. */
export type Line = Pick<Measurement, 'kind' | 'points' | 'branches' | 'shape' | 'bends' | 'ways'>;

type Places = readonly Geodetic[];

/** Enough that a leg across the whole screen shows no corners. */
const LEAST_STEPS = 24;
/** A long leg, drawn far out and looked at close by, has a step for each so many metres up to the most. */
const STEP_M = 100;
const MOST_STEPS = 240;
const METRES_PER_DEGREE = 111_320;

const between = (a: Geodetic, b: Geodetic, share: number): Geodetic => ({
  latDeg: a.latDeg + (b.latDeg - a.latDeg) * share,
  lonDeg: a.lonDeg + (b.lonDeg - a.lonDeg) * share,
});

function steps(at: (share: number) => Geodetic, a: Geodetic, b: Geodetic): Places {
  const east = Math.cos((a.latDeg * Math.PI) / 180);
  const metres = Math.hypot((b.lonDeg - a.lonDeg) * east, b.latDeg - a.latDeg) * METRES_PER_DEGREE;
  const count = Math.min(MOST_STEPS, Math.max(LEAST_STEPS, 2 * Math.ceil(metres / STEP_M / 2)));
  return [a, ...Array.from({ length: count - 1 }, (_, i) => at((i + 1) / count)), b];
}

/** The part of the spline from `a` to `b`, with the points before and after them if there are any. */
function curveOf(before: Geodetic | undefined, a: Geodetic, b: Geodetic, after?: Geodetic): Places {
  const east = Math.cos((a.latDeg * Math.PI) / 180);
  const knot = (p: Geodetic, q: Geodetic): number =>
    Math.max(Math.sqrt(Math.hypot((q.lonDeg - p.lonDeg) * east, q.latDeg - p.latDeg)), 1e-9);
  // At an end the line goes on as it came.
  const p0 = before ?? between(a, b, -1);
  const p3 = after ?? between(a, b, 2);
  const t1 = knot(p0, a);
  const t2 = t1 + knot(a, b);
  const t3 = t2 + knot(b, p3);
  return steps(
    (share) => {
      const t = t1 + (t2 - t1) * share;
      const a1 = between(p0, a, t / t1);
      const a2 = between(a, b, share);
      const a3 = between(b, p3, (t - t2) / (t3 - t2));
      const b1 = between(a1, a2, t / t2);
      const b2 = between(a2, a3, (t - t1) / (t3 - t1));
      return between(b1, b2, share);
    },
    a,
    b,
  );
}

/** The arc from `a` to `b` that passes through `via` halfway. */
function arcOf(a: Geodetic, via: Geodetic, b: Geodetic): Places {
  const pull = between(between(a, b, 0.5), via, 2);
  return steps((share) => between(between(a, pull, share), between(pull, b, share), share), a, b);
}

/** A leg is not bent by its very end, where a small pull would throw the rest of it far out. */
const LEAST_SHARE = 0.25;

/**
 * Where a leg from `a` to `b` passes halfway if it passes through `at` at about `share` of its way, where
 * the planner has hold of it.
 */
export function viaOf({ a, b }: Leg, share: number, at: Geodetic): Geodetic {
  const s = Math.min(1 - LEAST_SHARE, Math.max(LEAST_SHARE, share));
  const pulled = (key: 'latDeg' | 'lonDeg'): number =>
    (at[key] - (1 - s) ** 2 * a[key] - s ** 2 * b[key]) / (2 * s * (1 - s));
  const pull = { latDeg: pulled('latDeg'), lonDeg: pulled('lonDeg') };
  return between(between(a, b, 0.5), pull, 0.5);
}

/** The course of each leg of one path. */
function alongPath(open: Places, { kind, shape, bends, ways }: Line): readonly Places[] {
  const legs: Places[] = [];
  const isClosed = isEdge(kind) && open.length >= 3;
  // The edge of an area comes back to its first corner, and is as smooth there as at any other.
  const path = isClosed ? [...open, ...open.slice(0, 1)] : open;
  const [before, after] = isClosed ? [open.at(-1), open[1]] : [];
  for (const [i, b] of path.entries()) {
    const a = path[i - 1];
    if (a === undefined) continue;
    const isOfLeg = (each: { readonly a: Geodetic; readonly b: Geodetic }): boolean =>
      isSamePlace(each.a, a) && isSamePlace(each.b, b);
    let leg: Places = [a, b];
    if (shape === 'curved') leg = curveOf(path[i - 2] ?? before, a, b, path[i + 1] ?? after);
    // Until its road is found a leg goes on straight from where the last one ends.
    if (shape === 'roads') leg = ways.find(isOfLeg)?.points ?? [legs.at(-1)?.at(-1) ?? a, b];
    const via = bends.find(isOfLeg)?.via;
    const [from, to] = [leg[0], leg.at(-1)];
    if (via !== undefined && from !== undefined && to !== undefined) leg = arcOf(from, via, to);
    legs.push(leg);
  }
  return legs;
}

const courses = new WeakMap<Line, readonly (readonly Places[])[]>();

/** The course of every leg, path after path; worked out once for each line. */
export function courseOf(line: Line): readonly (readonly Places[])[] {
  let found = courses.get(line);
  if (found === undefined) {
    found = [line.points, ...line.branches].map((path) => alongPath(path, line));
    courses.set(line, found);
  }
  return found;
}

/** Each path of `line` as one line of places. */
export const coursePaths = (line: Line): readonly Places[] =>
  courseOf(line).map((legs) => legs.flatMap((leg, i) => (i === 0 ? leg : leg.slice(1))));

/** The course of one leg, counted through all paths. */
export const legCourse = (line: Line, leg: number): Places | undefined =>
  courseOf(line).flat()[leg];

/** The place at `share`, 0 to 1, of the steps of `course`. */
export function placeOn(course: Places, share: number): Geodetic | undefined {
  const step = share * (course.length - 1);
  const [a, b] = [course[Math.floor(step)], course[Math.ceil(step)]];
  return a === undefined || b === undefined ? undefined : between(a, b, step - Math.floor(step));
}

/**
 * `measurement` with a point put on its leg number `leg`, at `share` of the steps of its course. A bent
 * leg keeps its form: both halves are bent through the places it passed halfway along each.
 */
export function split(measurement: Measurement, leg: number, share: number): Measurement {
  const ends = legsOf(measurement)[leg];
  const course = legCourse(measurement, leg) ?? [];
  const at = placeOn(course, share);
  if (ends === undefined || at === undefined) return measurement;
  if (isSamePlace(at, ends.a) || isSamePlace(at, ends.b)) return measurement;
  const made = withPoint(measurement, leg, at);
  const isBent = measurement.bends.some(
    (bend) => isSamePlace(bend.a, ends.a) && isSamePlace(bend.b, ends.b),
  );
  if (!isBent) return made;
  const before = placeOn(course, share / 2) ?? null;
  const after = placeOn(course, (1 + share) / 2) ?? null;
  const parted = withBend(withBend(made, ends, null), { a: ends.a, b: at }, before);
  return withBend(parted, { a: at, b: ends.b }, after);
}

/** Whether the line runs anywhere but straight from point to point. */
export const isShaped = ({ shape, bends }: Pick<Line, 'shape' | 'bends'>): boolean =>
  shape !== 'straight' || bends.length > 0;
