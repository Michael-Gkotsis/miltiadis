/**
 * A leg given as a bearing and a length (M2 plan, T61).
 *
 * @remarks
 * Owns: reading the two figures and the place that such a leg ends at.
 * Does not own: the fields (`../ui/numbers-card.tsx`) or adding the leg (`../model/measure-session.ts`).
 * Runs in: Electron renderer, without the DOM.
 */
import { geodesicDirect, trueBearingFromDegrees, type Geodetic } from '@miltiadis/domain';
import { directionOf, type North } from '@/shared/lib/index.ts';

/** The longest leg that can be typed, in metres. */
export const MAX_LEG_M = 100_000;
export const MIN_LEG_M = 0.1;

const UNITS_PER_DEGREE = 2 ** 32 / 360;
/** Grid north turns along a leg: each round takes most of what is left of the error away. */
const ROUNDS = 4;

/** A figure in a decimal comma or point from `min` to `max`, or null. */
export function figureOf(text: string, min: number, max: number): number | null {
  if (!/^\s*\d+([.,]\d*)?\s*$/.test(text)) return null;
  const value = Number(text.replace(',', '.'));
  return value >= min && value <= max ? value : null;
}

/** The turn from `from` to `to` the short way round, in degrees. */
const turnTo = (from: number, to: number): number => ((((to - from) % 360) + 540) % 360) - 180;

/**
 * Where a leg of `metres` over the ground ends whose bearing reads `degrees` from the chosen north; null
 * where there is no such north, as outside the area of a grid.
 */
export function endOfLeg(
  from: Geodetic,
  degrees: number,
  metres: number,
  north: North,
): Geodetic | null {
  let initial = degrees;
  let end: Geodetic | null = null;
  for (let round = 0; round < ROUNDS; round += 1) {
    const reached = geodesicDirect(from, trueBearingFromDegrees(initial), metres);
    if (!reached.ok) return null;
    end = reached.value;
    const direction = directionOf(from, end, north);
    if (direction === null) return null;
    initial += turnTo(direction.value / UNITS_PER_DEGREE, degrees);
  }
  return end;
}
