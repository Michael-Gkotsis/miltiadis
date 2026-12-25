/**
 * The edge of a strip along a line: a corridor or a wide arrow (ADR-0074).
 *
 * @remarks
 * Owns: laying the two sides off beside the line, round the outside of its turns and without loops on the inside,
 * and the head of an arrow.
 * Does not own: the course of the line (`course.ts`) or how wide a strip is (`figures.ts`).
 * Runs in: Electron renderer, without the DOM.
 *
 * It is worked out on flat ground, where it is as exact as it is drawn. A strip that lies over itself keeps an edge
 * that crosses itself: what it covers cannot then be said. So does one whose end is bent back into it.
 */
import type { Geodetic } from '@miltiadis/domain';
import type { Strip } from '../model/measurement.ts';

type Places = readonly Geodetic[];

const DEG = Math.PI / 180;
/** The earth of WGS 84: its radius at the equator, and how flat it is. */
const EARTH = { radiusM: 6_378_137, flatness: 0.006_694_38 };
/** Round the outside of a turn there is a corner for every so many radians. */
const CORNER_EVERY = 10 * DEG;
/** Two corners nearer to each other than this are one. */
const SAME_M = 0.001;
/** By as much a side may lie too near to its line: what numbers of this size are rounded by, and more. */
const LEAST_LOOP_M = 1e-6;
/** Where a side was cut, both parts end this near to each other. */
const JOINED_M = 0.01;
/** The longest piece at an end that may be left out, in halves of the width. */
const MOST_LOST_END = 3;
/** A side that crosses itself more often than this is left as it is. */
const MOST_CUTS = 10_000;

/** East and north of `from`, in metres on flat ground. */
type Flat = readonly [number, number];

/** Turns places near `middle` into metres and back, with the length that a degree has there. */
function flatOf(middle: Geodetic) {
  const latitude = middle.latDeg * DEG;
  const bulge = 1 - EARTH.flatness * Math.sin(latitude) ** 2;
  const north = (DEG * EARTH.radiusM * (1 - EARTH.flatness)) / bulge ** 1.5;
  const east = (DEG * EARTH.radiusM * Math.cos(latitude)) / Math.sqrt(bulge);
  return {
    to: ({ latDeg, lonDeg }: Geodetic): Flat => [
      (lonDeg - middle.lonDeg) * east,
      (latDeg - middle.latDeg) * north,
    ],
    back: ([x, y]: Flat): Geodetic => ({
      latDeg: middle.latDeg + y / north,
      lonDeg: middle.lonDeg + x / east,
    }),
  };
}

/** Halfway between the outermost of `places`. */
function middleOf(places: Places): Geodetic {
  let [west, south, east, north] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { latDeg, lonDeg } of places) {
    [west, east] = [Math.min(west, lonDeg), Math.max(east, lonDeg)];
    [south, north] = [Math.min(south, latDeg), Math.max(north, latDeg)];
  }
  return { latDeg: (south + north) / 2, lonDeg: (west + east) / 2 };
}

const way = ([ax, ay]: Flat, [bx, by]: Flat): Flat => {
  const length = Math.hypot(bx - ax, by - ay) || 1;
  return [(bx - ax) / length, (by - ay) / length];
};

function fromLeg([x, y]: Flat, [ax, ay]: Flat, [bx, by]: Flat): number {
  const [dx, dy] = [bx - ax, by - ay];
  const length = dx * dx + dy * dy;
  const share = length === 0 ? 0 : ((x - ax) * dx + (y - ay) * dy) / length;
  const t = Math.min(1, Math.max(0, share));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}

const lengthOf = ([ax, ay]: Flat, [bx, by]: Flat): number => Math.hypot(bx - ax, by - ay);

const between = ([ax, ay]: Flat, [bx, by]: Flat, share: number): Flat => [
  ax + (bx - ax) * share,
  ay + (by - ay) * share,
];

/** Where the legs from `a` to `b` and from `c` to `d` cross; null where they do not. */
function crossingOf(a: Flat, b: Flat, c: Flat, d: Flat): Flat | null {
  const [rx, ry, sx, sy] = [b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]];
  const turn = rx * sy - ry * sx;
  if (turn === 0) return null;
  const [x, y] = [c[0] - a[0], c[1] - a[1]];
  const t = (x * sy - y * sx) / turn;
  const u = (x * ry - y * rx) / turn;
  return t < 0 || t > 1 || u < 0 || u > 1 ? null : between(a, b, t);
}

/** West, south, east and north. */
type Bounds = readonly [number, number, number, number];

const boundsOf = (a: Flat, b: Flat, more = 0): Bounds => [
  Math.min(a[0], b[0]) - more,
  Math.min(a[1], b[1]) - more,
  Math.max(a[0], b[0]) + more,
  Math.max(a[1], b[1]) + more,
];

const doMeet = (a: Bounds, b: Bounds): boolean =>
  a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

/**
 * Finds the legs of a path near a place without looking at each: the bounds of two neighbours are held together,
 * then those of two such pairs, and so on. A drag asks for thousands of places on a long line.
 */
function legsNear(path: readonly Flat[]) {
  const legs = path.slice(1).map((b, i) => boundsOf(path[i] ?? b, b));
  const levels: (readonly Bounds[])[] = [legs];
  for (let last = legs; last.length > 1;) {
    const next: Bounds[] = [];
    for (let i = 0; i < last.length; i += 2) {
      const [a, b] = [last[i], last[i + 1]];
      if (a === undefined) break;
      const [west, south, east, north] = b ?? a;
      next.push([
        Math.min(a[0], west),
        Math.min(a[1], south),
        Math.max(a[2], east),
        Math.max(a[3], north),
      ]);
    }
    levels.push(next);
    last = next;
  }
  /** Whether `test` holds for a leg that `bounds` meets; the leg from corner `i` to the next. */
  const some = (
    bounds: Bounds,
    test: (i: number) => boolean,
    level = levels.length - 1,
    i = 0,
  ): boolean => {
    const own = levels[level]?.[i];
    if (own === undefined || !doMeet(own, bounds)) return false;
    if (level === 0) return test(i);
    return some(bounds, test, level - 1, 2 * i) || some(bounds, test, level - 1, 2 * i + 1);
  };
  return some;
}

/** A corner of a side; `round` is the corner of the line that the side goes round from there to the next. */
interface Corner {
  readonly at: Flat;
  readonly round?: Flat;
}

/** The corners `half` metres to the right of `line`, with what overshoots inside a turn still among them. */
function offsetOf(line: readonly Flat[], half: number): readonly Corner[] {
  const out: Corner[] = [];
  const beside = ([x, y]: Flat, [dx, dy]: Flat, metres = half): Flat => [
    x + dy * metres,
    y - dx * metres,
  ];
  for (const [i, b] of line.entries()) {
    const [a, c] = [line[i - 1], line[i + 1]];
    if (a === undefined || c === undefined) {
      const along = a === undefined ? c && way(b, c) : way(a, b);
      if (along !== undefined) out.push({ at: beside(b, along) });
      continue;
    }
    const [before, after] = [way(a, b), way(b, c)];
    const turn = Math.atan2(
      before[0] * after[1] - before[1] * after[0],
      before[0] * after[0] + before[1] * after[1],
    );
    const start = Math.atan2(before[1], before[0]);
    const cut = half * Math.tan(Math.abs(turn) / 2);
    if (turn <= 0 && 2 * cut <= Math.min(lengthOf(a, b), lengthOf(b, c))) {
      // Both sides meet in one point, on the line that halves the turn.
      const angle = start + turn / 2;
      out.push({
        at: beside(b, [Math.cos(angle), Math.sin(angle)], half / Math.cos(turn / 2)),
      });
      continue;
    }
    const steps = turn < 0 ? 0 : Math.floor(turn / CORNER_EVERY);
    for (let k = 0; k <= steps; k += 1) {
      const angle = start + (turn * k) / (steps + 1);
      const at = k === 0 ? before : ([Math.cos(angle), Math.sin(angle)] as const);
      out.push({ at: beside(b, at), ...(turn < 0 ? {} : { round: b }) });
    }
    out.push({ at: beside(b, after) });
  }
  return out;
}

/** `path` without a corner that lies on the one before it. */
const apart = (path: readonly Flat[]): readonly Flat[] =>
  path.reduce<Flat[]>((out, at) => {
    const last = out.at(-1);
    if (last === undefined || lengthOf(last, at) > SAME_M) out.push(at);
    return out;
  }, []);

/**
 * The line `half` metres to the right of `line`.
 *
 * The side is cut wherever it crosses itself, and what then lies nearer to the line than `half` is left out: the
 * loop inside a turn that is sharper than the strip is wide. What is left joins up where it was cut. Where it does
 * not, the strip lies over another part of itself, and the side stays as it was.
 */
function beside(line: readonly Flat[], half: number): readonly Flat[] {
  const raw = offsetOf(line, half);
  const path = raw.map(({ at }) => at);
  const [someOfLine, someOfPath] = [legsNear(line), legsNear(path)];
  const isNear = (at: Flat): boolean =>
    someOfLine(boundsOf(at, at, half), (i) => {
      const [a, b] = [line[i], line[i + 1]];
      return a !== undefined && b !== undefined && fromLeg(at, a, b) < half - LEAST_LOOP_M;
    });

  const out: Flat[] = [];
  /** The corners that were left out since the last that was kept. */
  let left: Flat[] = [];
  let cutCount = 0;
  let leftM = 0;
  const isShort = (): boolean => leftM <= MOST_LOST_END * half;
  for (const [i, { at: a, round }] of raw.entries()) {
    const b = path[i + 1];
    if (b === undefined) break;
    const cuts = [a, b];
    someOfPath(boundsOf(a, b), (k) => {
      const [c, d] = [path[k], path[k + 1]];
      if (Math.abs(k - i) > 1 && c !== undefined && d !== undefined) {
        const met = crossingOf(a, b, c, d);
        if (met !== null) cuts.push(met);
      }
      return cutCount + cuts.length > MOST_CUTS;
    });
    cutCount += cuts.length - 2;
    // Wound up like this it lies over itself many times.
    if (cutCount >= MOST_CUTS - 2) return apart(path);
    cuts.sort((one, other) => lengthOf(a, one) - lengthOf(a, other));
    for (const [k, to] of cuts.entries()) {
      const from = cuts[k - 1];
      if (from === undefined) continue;
      const middle = between(from, to, 0.5);
      // Round a corner the side is an arc, which its chord lies inside of.
      const [dx, dy] = round === undefined ? [0, 0] : way(round, middle);
      const seen: Flat =
        round === undefined ? middle : [round[0] + dx * half, round[1] + dy * half];
      if (isNear(seen)) {
        if (left.length === 0) left.push(from);
        if (to === b) left.push(to);
        leftM += lengthOf(from, to);
        continue;
      }
      const last = out.at(-1);
      const isJoined = last === undefined ? isShort() : lengthOf(last, from) < JOINED_M;
      if (!isJoined) for (const at of left) out.push(at);
      out.push(from, to);
      left = [];
      leftM = 0;
    }
  }
  // An end that is shorter than the strip is wide may lie within it.
  if (!isShort() || out.length === 0) for (const at of left) out.push(at);
  return apart(out);
}

/** The edge of the strip along `course`: a corridor, or an arrow whose tip is the end of the course. */
export function stripEdge(course: Places, { widthM, headM }: Strip): Places {
  if (course.length < 2) return [];
  const flat = flatOf(middleOf(course));
  let line = apart(course.map(flat.to));
  if (line.length < 2) return [];
  let head: readonly Flat[] = [];
  const tip = line.at(-1);
  if (headM !== null && tip !== undefined) {
    // The head is as long as it is wide, but leaves a third of the way to the body.
    const lengths = line.slice(1).map((b, i) => {
      const [x, y] = line[i] ?? b;
      return Math.hypot(b[0] - x, b[1] - y);
    });
    let left = Math.min(headM, (lengths.reduce((sum, each) => sum + each, 0) * 2) / 3);
    const body = [...line];
    while (body.length > 1) {
      const [a, b] = [body.at(-2), body.at(-1)];
      if (a === undefined || b === undefined) break;
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (length > left) {
        const [dx, dy] = way(a, b);
        body[body.length - 1] = [b[0] - dx * left, b[1] - dy * left];
        break;
      }
      left -= length;
      body.pop();
    }
    const neck = body.at(-1) ?? tip;
    const [dx, dy] = way(neck, tip);
    const wing = Math.max(headM, widthM) / 2;
    head = [
      [neck[0] + dy * wing, neck[1] - dx * wing],
      tip,
      [neck[0] - dy * wing, neck[1] + dx * wing],
    ];
    line = apart(body);
  }
  const right = beside(line, widthM / 2);
  const left = beside(line.toReversed(), widthM / 2);
  const edge = apart([...right, ...head, ...left]).map(flat.back);
  return [...edge, ...edge.slice(0, 1)];
}
