/**
 * Ground as convex pieces: cutting it along the edges of a frame.
 *
 * @remarks
 * Owns: the shapes, what of some ground lies inside and outside a convex shape, and boxes round shapes.
 * Does not own: which frame counts before which (the callers).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * Every shape here is a convex polygon, since a frame is one and what is left beside it can be cut into
 * some. So no general polygon clipping is needed, and none of its special cases.
 */
import { abs, max, min } from '../det-math/exact.ts';

/** A place in a square whose sides are 0 to 1, eastward and southward. */
export type SquarePoint = readonly [x: number, y: number];

/** A convex shape by its corners, in either sense; the first is not repeated. */
export type Convex = readonly SquarePoint[];

/** A box in that square. */
export interface SquareBox {
  readonly west: number;
  readonly north: number;
  readonly east: number;
  readonly south: number;
}

/** UNITS: of the area of the square. A smaller piece is only a corner or an edge that two shapes share. */
const LEAST_AREA = 1e-12;

/** A box as a shape. */
export function boxShape({ west, north, east, south }: SquareBox): Convex {
  return [
    [west, north],
    [east, north],
    [east, south],
    [west, south],
  ];
}

/** The box round a shape. */
export function boxOf(shape: Convex): SquareBox {
  let [west, north, east, south] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of shape) {
    [west, north] = [min(west, x), min(north, y)];
    [east, south] = [max(east, x), max(south, y)];
  }
  return { west, north, east, south };
}

/** Whether two boxes share ground. */
export function meets(a: SquareBox, b: SquareBox): boolean {
  return a.west < b.east && a.east > b.west && a.north < b.south && a.south > b.north;
}

/** Twice the area: positive for corners in one sense, negative in the other. */
function doubleArea(shape: Convex): number {
  return shape.reduce((sum, [x, y], i) => {
    const [nextX, nextY] = shape[(i + 1) % shape.length] ?? [x, y];
    return sum + x * nextY - nextX * y;
  }, 0);
}

/** `shape` with its corners in the sense in which `sideOf` is positive for a place inside. */
export function turned(shape: Convex): Convex {
  return doubleArea(shape) >= 0 ? shape : [...shape].reverse();
}

/** On which side of the line from `a` to `b` a place lies: 0 on the line itself. */
export function sideOf([x, y]: SquarePoint, a: SquarePoint, b: SquarePoint): number {
  return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
}

/** The parts of `shape` on the two sides of the line from `a` to `b`, the positive side first. */
function split(shape: Convex, a: SquarePoint, b: SquarePoint): readonly [Convex, Convex] {
  const over: SquarePoint[] = [];
  const under: SquarePoint[] = [];
  for (const [i, from] of shape.entries()) {
    const to = shape[(i + 1) % shape.length] ?? from;
    const [here, there] = [sideOf(from, a, b), sideOf(to, a, b)];
    if (here >= 0) over.push(from);
    if (here <= 0) under.push(from);
    if (here * there < 0) {
      const share = here / (here - there);
      const at: SquarePoint = [
        from[0] + (to[0] - from[0]) * share,
        from[1] + (to[1] - from[1]) * share,
      ];
      over.push(at);
      under.push(at);
    }
  }
  return [over, under];
}

const isGround = (shape: Convex): boolean => abs(doubleArea(shape)) > LEAST_AREA;

/** Some ground in two parts. */
interface Cut {
  readonly inside: readonly Convex[];
  readonly outside: readonly Convex[];
}

/** `ground` cut along the edges of `shapes`: the pieces in one of them, and those outside of all. */
export function cut(ground: readonly Convex[], shapes: readonly Convex[]): Cut {
  return shapes.reduce<Cut>(
    ({ inside, outside }, shape) => {
      const next = cutByOne(outside, shape);
      return { inside: [...inside, ...next.inside], outside: next.outside };
    },
    { inside: [], outside: ground },
  );
}

function cutByOne(ground: readonly Convex[], shape: Convex): Cut {
  const edge = turned(shape);
  const box = boxOf(shape);
  const inside: Convex[] = [];
  const outside: Convex[] = [];
  for (const piece of ground) {
    const off: Convex[] = [];
    let rest = piece;
    if (meets(boxOf(piece), box)) {
      for (const [i, a] of edge.entries()) {
        const [over, under] = split(rest, a, edge[(i + 1) % edge.length] ?? a);
        if (isGround(under)) off.push(under);
        rest = over;
      }
    } else rest = [];
    // A piece that the shape only passes by stays whole: a cut would cost work and leave a seam.
    if (!isGround(rest)) outside.push(piece);
    else {
      inside.push(rest);
      outside.push(...off);
    }
  }
  return { inside, outside };
}

/** Shapes that are cut out of one box at once: each cut splits what is left, so many cost far more than few. */
const MOST_AT_ONCE = 8;
/** How often a box is quartered: of the world, down to some 600 m. */
const MOST_QUARTERINGS = 16;

/** The ground of `box` that no shape covers. */
export function outsideOf(
  box: SquareBox,
  shapes: readonly Convex[],
  quarterings: number = MOST_QUARTERINGS,
): readonly Convex[] {
  const near = shapes.filter((shape) => meets(boxOf(shape), box));
  const whole = [boxShape(box)];
  if (near.length <= MOST_AT_ONCE || quarterings === 0) return cut(whole, near).outside;
  if (near.some((shape) => cut(whole, [shape]).outside.length === 0)) return [];
  const { west, north, east, south } = box;
  const [x, y] = [(west + east) / 2, (north + south) / 2];
  return [
    { west, north, east: x, south: y },
    { west: x, north, east, south: y },
    { west, north: y, east: x, south },
    { west: x, north: y, east, south },
  ].flatMap((quarter) => outsideOf(quarter, near, quarterings - 1));
}
