/**
 * The figures that have a size on the ground: rectangle, circle, ellipse, sector, corridor and wide arrow
 * (ADR-0074).
 *
 * @remarks
 * Owns: their edges, the points by which each is changed, and what a moved point does to the size.
 * Does not own: the course of a line (`course.ts`), the look (`features.ts`) or the pointer.
 * Runs in: Electron renderer, without the DOM.
 *
 * Sizes and bearings are laid off on the ellipsoid, so a circle of 500 m has 500 m to every side; the
 * width of a corridor is laid off on flat ground beside its line, where it is as exact as it is drawn.
 */
import {
  geodesicDirect,
  geodesicInverse,
  trueBearingFromDegrees,
  type Geodetic,
} from '@miltiadis/domain';
import type { Box, Extent, Measurement, Sector, Strip } from '../model/measurement.ts';
import { isEdge, type MeasureKind } from '../model/kinds.ts';
import { coursePaths, type Line } from './course.ts';
import { isSamePlace, pathsOf, withMoved } from './shape.ts';

type Places = readonly Geodetic[];

const ROUND_CORNERS = 96;
const METRES_PER_DEGREE = 111_320;
/** UNITS: metres. Nothing is made smaller by a drag. */
const LEAST_M = 1;
/** UNITS: degrees. */
const LEAST_SECTOR = 1;
/** How wide a new sector opens. */
const SECTOR_DEG = 60;
/** A new corridor and a new wide arrow, as a share of their length. */
const STRIP_SHARE = 0.1;
/** The head of a wide arrow as it is made, to its body. */
const HEAD_TO_BODY = 2;

const whole = (deg: number): number => ((deg % 360) + 360) % 360;

/** The place `metres` from `at` on the true bearing `deg`; `at` itself where there is none. */
export function off(at: Geodetic, deg: number, metres: number): Geodetic {
  if (metres === 0) return at;
  const found = geodesicDirect(at, trueBearingFromDegrees(whole(deg)), metres);
  return found.ok ? found.value : at;
}

interface Polar {
  readonly deg: number;
  readonly metres: number;
}

/** The true bearing and the distance from `a` to `b`. */
export function polar(a: Geodetic, b: Geodetic): Polar {
  const line = geodesicInverse(a, b);
  if (!line.ok) return { deg: 0, metres: 0 };
  const { distanceM, initial } = line.value;
  return { deg: initial / UNITS_PER_DEGREE, metres: distanceM };
}

const DEG = Math.PI / 180;
/** The units of a bearing: the circle has 2^32 of them. */
const UNITS_PER_DEGREE = 2 ** 32 / 360;

/** The place that lies `along` and `across` metres from the middle of a box. */
function inBox(centre: Geodetic, { turnDeg }: Box, along: number, across: number): Geodetic {
  return off(centre, turnDeg + Math.atan2(across, along) / DEG, Math.hypot(along, across));
}

const boxCorners = (centre: Geodetic, box: Box): Places => {
  const [l, w] = [box.lengthM / 2, box.widthM / 2];
  return [
    inBox(centre, box, l, w),
    inBox(centre, box, -l, w),
    inBox(centre, box, -l, -w),
    inBox(centre, box, l, -w),
  ];
};

/** `count` steps of the way round, from 0 to 1. */
const round = <T>(count: number, of: (share: number) => T): readonly T[] =>
  Array.from({ length: count + 1 }, (_, i) => of(i / count));

const ellipse = (centre: Geodetic, box: Box): Places =>
  round(ROUND_CORNERS, (share) => {
    const angle = 2 * Math.PI * (share % 1);
    return inBox(
      centre,
      box,
      (box.lengthM / 2) * Math.cos(angle),
      (box.widthM / 2) * Math.sin(angle),
    );
  });

/** How wide a sector opens, in degrees: a full circle where both bearings are the same. */
export const openingOf = ({ fromDeg, toDeg }: Sector): number => whole(toDeg - fromDeg) || 360;

function sectorEdge(centre: Geodetic, sector: Sector): Places {
  const { fromDeg, nearM, farM } = sector;
  const opening = openingOf(sector);
  const steps = Math.max(2, Math.ceil((ROUND_CORNERS * opening) / 360));
  const arc = (metres: number): Places =>
    round(steps, (share) => off(centre, fromDeg + opening * share, metres));
  const far = arc(farM);
  const near = nearM === 0 ? [centre] : arc(nearM).toReversed();
  const edge = [...far, ...near];
  return [...edge, ...edge.slice(0, 1)];
}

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

/**
 * The line `half` metres to the right of `line`. What would lie nearer to the line than that, inside a
 * sharp turn, is left out, so that the edge has no loops.
 */
function beside(line: readonly Flat[], half: number): readonly Flat[] {
  const out: Flat[] = [];
  const add = ([x, y]: Flat, [dx, dy]: Flat): void => {
    out.push([x + dy * half, y - dx * half]);
  };
  for (const [i, b] of line.entries()) {
    const [a, c] = [line[i - 1], line[i + 1]];
    const before = a === undefined ? undefined : way(a, b);
    const after = c === undefined ? undefined : way(b, c);
    if (before !== undefined) add(b, before);
    if (before !== undefined && after !== undefined) {
      // Round the outside of a turn, a step for every ten degrees.
      const turn = Math.atan2(
        before[0] * after[1] - before[1] * after[0],
        before[0] * after[0] + before[1] * after[1],
      );
      const steps = Math.floor(Math.abs(turn) / (10 * DEG));
      const start = Math.atan2(before[1], before[0]);
      for (let k = 1; k <= steps; k += 1) {
        const angle = start + (turn * k) / (steps + 1);
        add(b, [Math.cos(angle), Math.sin(angle)]);
      }
    }
    if (after !== undefined) add(b, after);
  }
  const least = half * 0.995;
  return out.filter((at) =>
    line.every((b, i) => {
      const a = line[i - 1];
      return a === undefined || fromLeg(at, a, b) >= least;
    }),
  );
}

/** The edge of the strip along `course`: a corridor, or an arrow whose tip is the end of the course. */
function stripEdge(course: Places, { widthM, headM }: Strip): Places {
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

type Covering = Line & Pick<Measurement, 'extent'>;
const edges = new WeakMap<Covering, readonly Places[]>();

/** The edges of what `measurement` covers, each closed; none for what covers nothing. */
export function edgesOf(measurement: Covering): readonly Places[] {
  let found = edges.get(measurement);
  if (found === undefined) {
    found = edgesAt(measurement);
    edges.set(measurement, found);
  }
  return found;
}

function edgesAt(measurement: Covering): readonly Places[] {
  const { kind, points, extent } = measurement;
  const [centre] = points;
  if (centre === undefined) return [];
  if (extent?.kind === 'box') {
    if (kind !== 'rectangle') return [ellipse(centre, extent)];
    const corners = boxCorners(centre, extent);
    return [[...corners, ...corners.slice(0, 1)]];
  }
  if (extent?.kind === 'sector') return [sectorEdge(centre, extent)];
  if (extent?.kind === 'strip') {
    return coursePaths(measurement).map((course) => stripEdge(course, extent));
  }
  // The course of an edge comes back to its first corner.
  return isEdge(kind) ? coursePaths(measurement) : [];
}

const grips = new WeakMap<Measurement, Places>();

/** The points by which a drawing is changed: its own, or the middle, corners and ends of a figure. */
export function gripsOf(measurement: Measurement): Places {
  let found = grips.get(measurement);
  if (found === undefined) {
    found = gripsAt(measurement);
    grips.set(measurement, found);
  }
  return found;
}

function gripsAt(measurement: Measurement): Places {
  const { kind, points, extent } = measurement;
  const [centre] = points;
  if (centre === undefined || extent === null || extent.kind === 'strip') {
    return pathsOf(measurement).flat();
  }
  if (extent.kind === 'sector') {
    const { fromDeg, toDeg, nearM, farM } = extent;
    const middle = fromDeg + openingOf(extent) / 2;
    const near = nearM === 0 ? [] : [off(centre, middle, nearM)];
    return [centre, off(centre, fromDeg, farM), off(centre, toDeg, farM), ...near];
  }
  const { lengthM, widthM } = extent;
  const front = inBox(centre, extent, lengthM / 2, 0);
  if (kind === 'circle') return [centre, front];
  if (kind === 'ellipse') return [centre, front, inBox(centre, extent, 0, widthM / 2)];
  return [centre, front, ...boxCorners(centre, extent)];
}

/** Metres are kept to the centimetre, and bearings to a thousandth of a degree. */
const tidy = (metres: number): number => Math.max(LEAST_M, Math.round(metres * 100) / 100);
const tidyDeg = (deg: number): number => Math.round(whole(deg) * 1_000) / 1_000;

/** `box` with the corner number `corner` at `to`; the corner across from it stays. */
function withCorner(centre: Geodetic, box: Box, corner: number, to: Geodetic) {
  const fixed = boxCorners(centre, box)[(corner + 2) % 4] ?? centre;
  const { deg, metres } = polar(fixed, to);
  const angle = (deg - box.turnDeg) * DEG;
  const lengthM = tidy(Math.abs(metres * Math.cos(angle)));
  const widthM = tidy(Math.abs(metres * Math.sin(angle)));
  return { centre: off(fixed, deg, metres / 2), box: { ...box, lengthM, widthM } };
}

/** `measurement` with its point at `from`, one of `gripsOf`, moved to `to`; as it is where it cannot go. */
export function movedAt(measurement: Measurement, from: Geodetic, to: Geodetic): Measurement {
  const { extent } = measurement;
  const isSized = extent !== null && extent.kind !== 'strip';
  return isSized ? withGrip(measurement, from, to) : withMoved(measurement, from, to);
}

/** The same for a figure with a size. */
function withGrip(measurement: Measurement, from: Geodetic, to: Geodetic): Measurement {
  const { points, extent, kind } = measurement;
  const [centre] = points;
  const grip = gripsOf(measurement).findIndex((each) => isSamePlace(each, from));
  if (centre === undefined || extent === null || extent.kind === 'strip') return measurement;
  if (grip === -1 || isSamePlace(from, to)) return measurement;
  if (grip === 0) return { ...measurement, points: [to] };
  const { deg, metres } = polar(centre, to);
  if (metres === 0) return measurement;
  const size = (next: Extent): Measurement => ({ ...measurement, extent: next });
  if (extent.kind === 'sector') {
    const { nearM, farM } = extent;
    if (grip === 3) return size({ ...extent, nearM: Math.min(tidy(metres), farM - LEAST_M) });
    const far = Math.max(tidy(metres), nearM + LEAST_M);
    const next = { ...extent, farM: far, [grip === 1 ? 'fromDeg' : 'toDeg']: tidyDeg(deg) };
    return openingOf(next) < LEAST_SECTOR ? measurement : size(next);
  }
  if (kind === 'circle')
    return size({ ...extent, lengthM: tidy(metres * 2), widthM: tidy(metres * 2) });
  if (grip === 1) return size({ ...extent, lengthM: tidy(metres * 2), turnDeg: tidyDeg(deg) });
  if (kind === 'ellipse') return size({ ...extent, widthM: tidy(metres * 2) });
  const moved = withCorner(centre, extent, grip - 2, to);
  return { ...measurement, points: [moved.centre], extent: moved.box };
}

/**
 * The points and the size of a new figure of `kind` that was drawn through `points`, on a map whose top is
 * at `turnDeg`; as they are for a kind without a size.
 */
export function madeOf(
  kind: MeasureKind,
  points: Places,
  turnDeg: number,
): Pick<Measurement, 'points' | 'extent'> {
  const [a, b] = [points[0], points.at(-1)];
  if (a === undefined || b === undefined) return { points, extent: null };
  if (kind === 'corridor' || kind === 'wide-arrow') {
    let length = 0;
    for (const [i, to] of points.entries()) length += polar(points[i - 1] ?? to, to).metres;
    // A round figure, which a planner would have typed.
    const step = 10 ** Math.floor(Math.log10(Math.max(1, length * STRIP_SHARE)));
    const widthM = tidy(Math.round((length * STRIP_SHARE) / step) * step);
    const headM = kind === 'corridor' ? null : widthM * HEAD_TO_BODY;
    return { points, extent: { kind: 'strip', widthM, headM } };
  }
  const { deg, metres } = polar(a, b);
  if (kind === 'circle') {
    const size = tidy(metres * 2);
    return { points: [a], extent: { kind: 'box', lengthM: size, widthM: size, turnDeg: 0 } };
  }
  if (kind === 'ellipse') {
    const box = { lengthM: tidy(metres * 2), widthM: tidy(metres), turnDeg: tidyDeg(deg) };
    return { points: [a], extent: { kind: 'box', ...box } };
  }
  if (kind === 'sector') {
    const [fromDeg, toDeg] = [tidyDeg(deg - SECTOR_DEG / 2), tidyDeg(deg + SECTOR_DEG / 2)];
    return {
      points: [a],
      extent: { kind: 'sector', fromDeg, toDeg, nearM: 0, farM: tidy(metres) },
    };
  }
  if (kind === 'rectangle') {
    const angle = (deg - turnDeg) * DEG;
    const lengthM = tidy(Math.abs(metres * Math.cos(angle)));
    const widthM = tidy(Math.abs(metres * Math.sin(angle)));
    const box: Box = { kind: 'box', lengthM, widthM, turnDeg: tidyDeg(turnDeg) };
    return { points: [off(a, deg, metres / 2)], extent: box };
  }
  return { points, extent: null };
}
