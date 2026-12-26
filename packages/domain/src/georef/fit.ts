/**
 * Where a map sheet lies: a fit from places on its picture to places in the grid that is printed on it
 * (M1 plan 4.13; M15-T02).
 *
 * @remarks
 * Owns: the kinds of sheet, the fit through control points and the two directions of it.
 * Does not own: which point is wrong and what a press suggests (`check-points.ts`); the grids and their
 * datums (`../geo/crs.ts`); warping the picture, which GDAL does from the same points.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * UNITS: a place on the sheet is in pixels, the column to the right and the row down, counted from the outer
 * corner of the first pixel. A place in the grid is east and north in metres. Printed degrees are projected
 * first, because a sheet is even in metres and not in degrees.
 *
 * DETERMINISM: the points are taken in the order of their ids, so the order in which they were placed
 * changes no bit. Test: `fit.test.ts`.
 */
import { err, ok, type Result } from '../core/result.ts';
import { max, sqrt } from '../det-math/exact.ts';
import { leastSquares } from './least-squares.ts';

/**
 * What a sheet can be. `similarity`: turned and enlarged evenly, which two points settle. `affine`: a flat
 * print or scan, whose two directions may differ. `projective`: photographed at an angle. `poly2`: paper
 * that is bent, or a projection that is not that of the grid.
 */
export type SheetModel = 'similarity' | 'affine' | 'projective' | 'poly2';

/** A place: column and row on the sheet, or east and north in the grid. */
export type Place = readonly [number, number];

/** A place on the sheet whose place in the grid is known. */
export interface ControlPoint {
  readonly id: number;
  readonly sheet: Place;
  readonly grid: Place;
}

/** A sheet that has its place. */
export interface SheetFit {
  readonly model: SheetModel;
  /** The place in the grid of a place on the sheet. */
  readonly toGrid: (place: Place) => Place;
  /**
   * The place on the sheet of a place in the grid. For `poly2` it is a fit of its own through the same points,
   * as GDAL makes it, and not the exact reverse of `toGrid`.
   */
  readonly toSheet: (place: Place) => Place;
}

/**
 * Why there is no fit: too few points; points that nearly lie on one line or on each other; or a sheet that
 * would lie face down, as it does when east and north were typed the wrong way round.
 */
export type FitError = 'too-few-points' | 'points-in-line' | 'mirrored';

/** The fewest points that settle each model. */
export const LEAST_POINTS: Readonly<Record<SheetModel, number>> = {
  similarity: 2,
  affine: 3,
  projective: 4,
  poly2: 6,
};

/** Moves the middle of a set of places to 0 and its longer side to 1, so that the equations stay solvable. */
interface Frame {
  readonly middle: Place;
  readonly span: number;
}

function frameOf(places: readonly Place[]): Frame {
  const side = (axis: 0 | 1): readonly [number, number] => {
    let low = Infinity;
    let high = -Infinity;
    for (const place of places) {
      if (place[axis] < low) low = place[axis];
      if (place[axis] > high) high = place[axis];
    }
    return [low, high];
  };
  const [west, east] = side(0);
  const [south, north] = side(1);
  return {
    middle: [(west + east) / 2, (south + north) / 2],
    span: max(east - west, north - south),
  };
}

const into = ({ middle, span }: Frame, [x, y]: Place): Place => [
  (x - middle[0]) / span,
  (y - middle[1]) / span,
];

const outOf = ({ middle, span }: Frame, [x, y]: Place): Place => [
  x * span + middle[0],
  y * span + middle[1],
];

type Move = (place: Place) => Place;

/** One equation: what stands before each unknown, and what the sum has to be. */
type Equation = readonly [factors: readonly number[], sum: number];

/**
 * The two equations that a point gives, with the unknowns of both directions in one list. The linear form of
 * `projective` weighs an error by the depth of its point, which stays near 1 on a sheet.
 */
const EQUATIONS: Readonly<
  Record<'similarity' | 'projective', (from: Place, to: Place) => readonly [Equation, Equation]>
> = {
  // The rows of the sheet count down and northings up, so the turn is that of a mirrored picture.
  similarity: ([x, y], [e, n]) => [
    [[x, y, 1, 0], e],
    [[-y, x, 0, 1], n],
  ],
  projective: ([x, y], [e, n]) => [
    [[x, y, 1, 0, 0, 0, -x * e, -y * e], e],
    [[0, 0, 0, x, y, 1, -x * n, -y * n], n],
  ],
};

/** What stands before each unknown of one direction, where east and north have unknowns of their own. */
const TERMS: Readonly<Record<'affine' | 'poly2', (place: Place) => readonly number[]>> = {
  affine: ([x, y]) => [1, x, y],
  poly2: ([x, y]) => [1, x, y, x * x, x * y, y * y],
};

function solve(equations: readonly Equation[]): readonly number[] | null {
  const columns = equations[0]?.[0].length ?? 0;
  const matrix = Float64Array.from(equations.flatMap(([factors]) => factors));
  const target = Float64Array.from(equations, ([, sum]) => sum);
  const unknowns = leastSquares(matrix, target, columns);
  return unknowns === null ? null : [...unknowns];
}

const sumOf = (factors: readonly number[], unknowns: readonly number[]): number =>
  factors.reduce((sum, factor, i) => sum + factor * (unknowns[i] ?? 0), 0);

/** A fit of one direction with unknowns of its own for east and for north. */
function moveByTerms(
  terms: (place: Place) => readonly number[],
  from: readonly Place[],
  to: readonly Place[],
): Move | null {
  const axis = (which: 0 | 1): readonly number[] | null =>
    solve(from.map((place, i) => [terms(place), to[i]?.[which] ?? 0]));
  const east = axis(0);
  const north = axis(1);
  if (east === null || north === null) return null;
  return (place) => {
    const factors = terms(place);
    return [sumOf(factors, east), sumOf(factors, north)];
  };
}

/** The nine numbers of a plane seen from a plane, row by row. */
type Plane = readonly [number, number, number, number, number, number, number, number, number];

const throughPlane =
  ([a, b, c, d, e, f, g, h, i]: Plane): Move =>
  ([x, y]) => {
    const depth = g * x + h * y + i;
    return [(a * x + b * y + c) / depth, (d * x + e * y + f) / depth];
  };

/** The way back; its scale does not matter, because `throughPlane` divides by the depth. */
const reversed = ([a, b, c, d, e, f, g, h, i]: Plane): Plane => [
  e * i - f * h,
  c * h - b * i,
  b * f - c * e,
  f * g - d * i,
  a * i - c * g,
  c * d - a * f,
  d * h - e * g,
  b * g - a * h,
  a * e - b * d,
];

/** The plane of a model that keeps straight lines straight; null when the points do not settle it. */
function planeOf(
  model: Exclude<SheetModel, 'poly2'>,
  from: readonly Place[],
  to: readonly Place[],
): Plane | null {
  const pairs = from.map((place, i) => [place, to[i] ?? place] as const);
  if (model === 'affine') {
    const axis = (which: 0 | 1): readonly number[] | null =>
      solve(pairs.map(([place, target]) => [TERMS.affine(place), target[which]]));
    const [c = 0, a = 0, b = 0] = axis(0) ?? [];
    const [f = 0, d = 0, e = 0] = axis(1) ?? [];
    // Points that settle one direction settle the other: both have the same factors.
    return a * e - b * d === 0 ? null : [a, b, c, d, e, f, 0, 0, 1];
  }
  const unknowns = solve(pairs.flatMap(([place, target]) => EQUATIONS[model](place, target)));
  if (unknowns === null) return null;
  if (model === 'similarity') {
    const [a = 0, b = 0, c = 0, d = 0] = unknowns;
    return a === 0 && b === 0 ? null : [a, b, c, b, -a, d, 0, 0, 1];
  }
  const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, g = 0, h = 0] = unknowns;
  // A point behind the eye would come out mirrored: no photograph shows a sheet like that.
  return from.every(([x, y]) => g * x + h * y + 1 > 0) ? [a, b, c, d, e, f, g, h, 1] : null;
}

/** Places a sheet by `points`, which may stand in any order; ids are unique. */
export function fitSheet(
  model: SheetModel,
  points: readonly ControlPoint[],
): Result<SheetFit, FitError> {
  if (points.length < LEAST_POINTS[model]) return err('too-few-points');
  const sorted = [...points].sort((a, b) => a.id - b.id);
  const sheetFrame = frameOf(sorted.map(({ sheet }) => sheet));
  const gridFrame = frameOf(sorted.map(({ grid }) => grid));
  if (sheetFrame.span === 0 || gridFrame.span === 0) return err('points-in-line');
  const sheet = sorted.map((point) => into(sheetFrame, point.sheet));
  const grid = sorted.map((point) => into(gridFrame, point.grid));
  let there: Move | null;
  let back: Move | null;
  if (model === 'poly2') {
    there = moveByTerms(TERMS.poly2, sheet, grid);
    back = moveByTerms(TERMS.poly2, grid, sheet);
  } else {
    const plane = planeOf(model, sheet, grid);
    there = plane && throughPlane(plane);
    back = plane && throughPlane(reversed(plane));
  }
  if (there === null || back === null) return err('points-in-line');
  // At 0 stands the middle of the points. To the right and then down is clockwise on a sheet and on the ground.
  const [middle, right, down] = [there([0, 0]), there([0.01, 0]), there([0, 0.01])];
  const turn =
    (right[0] - middle[0]) * (down[1] - middle[1]) - (right[1] - middle[1]) * (down[0] - middle[0]);
  if (!(turn < 0)) return err('mirrored');
  const [toGrid, toSheet] = [there, back];
  return ok({
    model,
    toGrid: (place) => outOf(gridFrame, toGrid(into(sheetFrame, place))),
    toSheet: (place) => outOf(sheetFrame, toSheet(into(gridFrame, place))),
  });
}

/** The straight distance between two places of one plane. */
export function distanceBetween([ax, ay]: Place, [bx, by]: Place): number {
  return sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by));
}

/** Metres of ground for a pixel of the sheet at `place`: along the longer of its two sides. */
export function groundPixelM({ toGrid }: SheetFit, place: Place): number {
  const [x, y] = place;
  const here = toGrid(place);
  return max(distanceBetween(here, toGrid([x + 1, y])), distanceBetween(here, toGrid([x, y + 1])));
}
