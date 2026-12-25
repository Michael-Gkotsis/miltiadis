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
 * that crosses itself: what it covers cannot then be said.
 */
import type { Geodetic } from '@miltiadis/domain';
import type { Strip } from '../model/measurement.ts';

type Places = readonly Geodetic[];

const DEG = Math.PI / 180;
const METRES_PER_DEGREE = 111_320;
/** Round the outside of a turn there is a corner for every so many radians. */
const CORNER_EVERY = 10 * DEG;

/** East and north of `from`, in metres on flat ground. */
type Flat = readonly [number, number];

/** Turns places near `from` into metres and back. */
function flatOf(from: Geodetic) {
  const east = METRES_PER_DEGREE * Math.cos(from.latDeg * DEG);
  return {
    to: ({ latDeg, lonDeg }: Geodetic): Flat => [
      (lonDeg - from.lonDeg) * east,
      (latDeg - from.latDeg) * METRES_PER_DEGREE,
    ],
    back: ([x, y]: Flat): Geodetic => ({
      latDeg: from.latDeg + y / METRES_PER_DEGREE,
      lonDeg: from.lonDeg + x / east,
    }),
  };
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

/** The points `half` metres to the right of `line`, with what overshoots inside a turn still in it. */
function offsetOf(line: readonly Flat[], half: number): readonly Flat[] {
  const out: Flat[] = [];
  const add = ([x, y]: Flat, [dx, dy]: Flat, metres = half): void => {
    out.push([x + dy * metres, y - dx * metres]);
  };
  for (const [i, b] of line.entries()) {
    const [a, c] = [line[i - 1], line[i + 1]];
    if (a === undefined || c === undefined) {
      const along = a === undefined ? c && way(b, c) : way(a, b);
      if (along !== undefined) add(b, along);
      continue;
    }
    const [before, after] = [way(a, b), way(b, c)];
    const turn = Math.atan2(
      before[0] * after[1] - before[1] * after[0],
      before[0] * after[0] + before[1] * after[1],
    );
    const start = Math.atan2(before[1], before[0]);
    const isInside = turn < 0;
    const cut = half * Math.tan(Math.abs(turn) / 2);
    if (isInside && cut <= Math.min(lengthOf(a, b), lengthOf(b, c))) {
      // Both sides meet in one point, on the line that halves the turn.
      const angle = start + turn / 2;
      add(b, [Math.cos(angle), Math.sin(angle)], half / Math.cos(turn / 2));
      continue;
    }
    add(b, before);
    const steps = isInside ? 0 : Math.floor(turn / CORNER_EVERY);
    for (let k = 1; k <= steps; k += 1) {
      const angle = start + (turn * k) / (steps + 1);
      add(b, [Math.cos(angle), Math.sin(angle)]);
    }
    add(b, after);
  }
  return out;
}

/** `path` without the loops in it: from where it crosses itself it goes on where it comes back there. */
function withoutLoops(path: readonly Flat[]): readonly Flat[] {
  const out: Flat[] = [];
  let i = 0;
  let from = path[0];
  while (from !== undefined) {
    out.push(from);
    const to = path[i + 1];
    if (to === undefined) break;
    let next = i + 1;
    let at = to;
    for (let k = path.length - 2; k > i + 1; k -= 1) {
      const [c, d] = [path[k], path[k + 1]];
      const met = c === undefined || d === undefined ? null : crossingOf(from, to, c, d);
      if (met === null) continue;
      [next, at] = [k, met];
      break;
    }
    i = next;
    from = at;
  }
  return out;
}

/**
 * The line `half` metres to the right of `line`. Inside a turn that is sharper than the strip is wide, what would
 * lie nearer to the line than that is left out with the loop that it makes.
 */
function beside(line: readonly Flat[], half: number): readonly Flat[] {
  const raw = offsetOf(line, half);
  const least = half * (1 - 1e-7);
  const isNear = (at: Flat): boolean =>
    line.some((b, i) => {
      const a = line[i - 1];
      if (a === undefined) return false;
      const isFar =
        Math.min(a[0], b[0]) - at[0] > half ||
        at[0] - Math.max(a[0], b[0]) > half ||
        Math.min(a[1], b[1]) - at[1] > half ||
        at[1] - Math.max(a[1], b[1]) > half;
      return !isFar && fromLeg(at, a, b) < least;
    });
  const near = new Set(raw.filter(isNear));
  if (near.size === 0) return raw;
  if (near.size === raw.length) return [...raw.slice(0, 1), ...raw.slice(-1)];

  /** The place between `far` and `close` where the line is `half` metres away again. */
  const edgeOf = (far: Flat, close: Flat): Flat => {
    let [out, inside] = [far, close];
    for (let i = 0; i < 40; i += 1) {
      const middle = between(out, inside, 0.5);
      if (isNear(middle)) inside = middle;
      else out = middle;
    }
    return out;
  };
  const out: Flat[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const at = raw[i];
    if (at === undefined) break;
    if (!near.has(at)) {
      out.push(at);
      continue;
    }
    let end = i;
    while (end + 1 < raw.length && near.has(raw[end + 1] ?? at)) end += 1;
    const [before, after] = [raw[i - 1], raw[end + 1]];
    const run = raw.slice(Math.max(0, i - 1), end + 2);
    const met = withoutLoops(run).filter((each) => !run.includes(each));
    if (met.length > 0) out.push(...met);
    else {
      if (before !== undefined) out.push(edgeOf(before, at));
      const last = raw[end];
      if (after !== undefined && last !== undefined) out.push(edgeOf(after, last));
    }
    i = end;
  }
  return out;
}

/** The edge of the strip along `course`: a corridor, or an arrow whose tip is the end of the course. */
export function stripEdge(course: Places, { widthM, headM }: Strip): Places {
  const [first] = course;
  if (first === undefined || course.length < 2) return [];
  const flat = flatOf(first);
  let line = course.map(flat.to);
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
    line = body;
  }
  const right = beside(line, widthM / 2);
  const left = beside(line.toReversed(), widthM / 2);
  const edge = [...right, ...head, ...left].map(flat.back);
  return [...edge, ...edge.slice(0, 1)];
}
