/**
 * The figures that have a size on the ground: rectangle, circle, ellipse, sector, corridor and wide arrow
 * (ADR-0074).
 *
 * @remarks
 * Owns: their edges, the points by which each is changed, and what a moved point does to the size.
 * Does not own: the course of a line (`course.ts`), the edge of a strip along it (`strip.ts`), the look
 * (`features.ts`) or the pointer.
 * Runs in: Electron renderer, without the DOM.
 *
 * Sizes and bearings are laid off on the ellipsoid, so a circle of 500 m has 500 m to every side.
 */
import {
  geodesicDirect,
  geodesicInverse,
  trueBearingFromDegrees,
  type Geodetic,
} from '@miltiadis/domain';
import type { Box, Extent, Measurement, Sector } from '../model/measurement.ts';
import { isEdge, type MeasureKind } from '../model/kinds.ts';
import { coursePaths, type Line } from './course.ts';
import { isSamePlace, pathsOf, withMoved } from './shape.ts';
import { stripEdge } from './strip.ts';

type Places = readonly Geodetic[];

const ROUND_CORNERS = 96;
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
