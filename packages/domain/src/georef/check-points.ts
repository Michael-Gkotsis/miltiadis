/**
 * What the control points of a map sheet say about each other: how far each is off, which one does not fit,
 * and which grid crossing a press most likely means (M15-T02).
 *
 * @remarks
 * Owns: `checkPoints` and `suggestCrossing`.
 * Does not own: the fit (`fit.ts`); wording for people; the accuracy of a datum (`../geo/datum.ts`).
 * Runs in: every runtime. No DOM, no Node imports.
 */
import { abs, max, round, sqrt } from '../det-math/exact.ts';
import {
  distanceBetween,
  fitSheet,
  groundPixelM,
  LEAST_POINTS,
  type ControlPoint,
  type Place,
  type SheetFit,
  type SheetModel,
} from './fit.ts';

/** How the points of a sheet agree. */
export interface PointCheck {
  /** The fit of the points that agree: of all, or of the others when one does not fit. The sheet lies by it. */
  readonly fit: SheetFit;
  /**
   * Metres between where each point was said to be and where the fit puts it, in the order of the points
   * given. With a point that does not fit, the fit is that of the others, so the wrong one shows its whole
   * error and the right ones are not blamed for it.
   */
  readonly offM: readonly number[];
  /** The one point that does not fit the others, with the place in the grid that they give it. */
  readonly odd: { readonly id: number; readonly expected: Place } | null;
}

/** A press is seldom more than this many pixels beside a crossing, so a smaller error blames nobody. */
const PRESS_PX = 3;

/** How many times further than the others a point must lie before it is named. */
const TIMES_OFF = 5;

const offBy = (fit: SheetFit, { sheet, grid }: ControlPoint): number =>
  distanceBetween(fit.toGrid(sheet), grid);

/** Root mean square of the errors over what the points say beyond the least that the model needs. */
function spreadM(fit: SheetFit, points: readonly ControlPoint[]): number {
  const squares = points.reduce((sum, point) => {
    const off = offBy(fit, point);
    return sum + off * off;
  }, 0);
  return sqrt(squares / max(1, points.length - LEAST_POINTS[fit.model]));
}

/** What is left when one point is taken out: the fit of the others and how far they are from it. */
interface LeftOut {
  readonly point: ControlPoint;
  readonly fit: SheetFit;
  readonly restM: number;
}

/** Takes out each point in turn; the attempt after which the others agree best comes first. */
function leaveEachOut(model: SheetModel, points: readonly ControlPoint[]): readonly LeftOut[] {
  return points
    .flatMap((point) => {
      const others = points.filter((other) => other !== point);
      const fitted = fitSheet(model, others);
      if (!fitted.ok) return [];
      return [{ point, fit: fitted.value, restM: spreadM(fitted.value, others) }];
    })
    .sort((a, b) => a.restM - b.restM);
}

/** The first attempts, down to the last that is not clearly worse than the best; `best` first. */
function asGoodAsBest(attempts: readonly LeftOut[]): readonly LeftOut[] {
  const [best] = attempts;
  if (best === undefined) return [];
  const pixelM = groundPixelM(best.fit, best.point.sheet);
  return attempts.filter(({ restM }) => restM <= 2 * max(best.restM, pixelM));
}

/**
 * Looks for the one point without which the others agree. It takes two points more than the model needs:
 * with only one more, every point can be blamed equally well.
 *
 * @remarks
 * Four corners and a point near the middle leave a tie: an error at one corner looks the same as one at
 * the corner across, because a model that may stretch and shear takes up either. A sheet is printed nearly
 * even in both directions, so the tie goes to the point without which the others agree with an even
 * sheet. Where that does not tell them apart either, nobody is named.
 */
function findOdd(model: SheetModel, points: readonly ControlPoint[]): LeftOut | null {
  if (points.length < LEAST_POINTS[model] + 2) return null;
  const suspects = asGoodAsBest(leaveEachOut(model, points));
  const evenSheet =
    suspects.length > 1 ? asGoodAsBest(leaveEachOut('similarity', points)) : suspects;
  if (evenSheet.length !== 1) return null;
  const odd = suspects.find(({ point }) => point === evenSheet[0]?.point);
  if (odd === undefined) return null;
  const pressM = PRESS_PX * groundPixelM(odd.fit, odd.point.sheet);
  return offBy(odd.fit, odd.point) > TIMES_OFF * max(odd.restM, pressM) ? odd : null;
}

/** Holds the points of a sheet against `fit`, which was made of them. */
export function checkPoints(fit: SheetFit, points: readonly ControlPoint[]): PointCheck {
  const odd = findOdd(fit.model, points);
  const judge = odd?.fit ?? fit;
  return {
    fit: judge,
    offM: points.map((point) => offBy(judge, point)),
    odd: odd && { id: odd.point.id, expected: judge.toGrid(odd.point.sheet) },
  };
}

/** The distances between printed grid lines, in metres. */
const SPACINGS_M = [100, 1_000, 10_000, 100_000] as const;

/** Printed grid lines stand at least this far apart, also on a sheet of few pixels. */
const LEAST_APART_PX = 100;

/** How far from a crossing a press may fall, as a part of the distance between the lines. */
const NEAR = 0.1;

const nearest = (value: number, spacing: number): number => round(value / spacing) * spacing;

/**
 * The crossing of the printed grid that a press at `place` most likely means, or null. It is asked for
 * once two points stand on crossings themselves; a sheet placed by churches and bridges has no use for it.
 */
export function suggestCrossing(
  fit: SheetFit,
  points: readonly ControlPoint[],
  place: Place,
): Place | null {
  const pixelM = groundPixelM(fit, place);
  const spacing = SPACINGS_M.find((metres) => metres >= LEAST_APART_PX * pixelM);
  if (spacing === undefined) return null;
  const isCrossing = ([e, n]: Place): boolean => e % spacing === 0 && n % spacing === 0;
  if (points.filter(({ grid }) => isCrossing(grid)).length < 2) return null;
  const [e, n] = fit.toGrid(place);
  const crossing: Place = [nearest(e, spacing), nearest(n, spacing)];
  const off = max(abs(crossing[0] - e), abs(crossing[1] - n));
  return off <= NEAR * spacing ? crossing : null;
}
