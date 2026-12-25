/**
 * A leg held to a fixed angle, as drawing programs do while `Ctrl` is held (M1 plan 8).
 *
 * @remarks
 * Owns: the step and the place on the nearest of the angles.
 * Does not own: when it applies (`../model/measure-session.ts`) or the keys (`../ui/use-input.ts`).
 * Runs in: Electron renderer, without the DOM.
 *
 * The angles count from the north that the planner reads bearings from, so the readout shows whole
 * steps.
 */
import { geodesicDirect, trueBearingFromDegrees, type Geodetic } from '@miltiadis/domain';
import { directionOf, type North } from '@/shared/lib/index.ts';

export const STEP_DEG = 15;

const UNITS_PER_DEGREE = 2 ** 32 / 360;

/** The place nearest to `at` in a direction from `from` that is a whole number of steps. */
export function heldToStep(from: Geodetic, at: Geodetic, north: North): Geodetic {
  const direction = directionOf(from, at, north);
  if (direction === null) return at;
  const degrees = direction.value / UNITS_PER_DEGREE;
  const turn = Math.round(degrees / STEP_DEG) * STEP_DEG - degrees;
  const held = geodesicDirect(
    from,
    trueBearingFromDegrees(direction.initial / UNITS_PER_DEGREE + turn),
    direction.distanceM * Math.cos((turn * Math.PI) / 180),
  );
  return held.ok ? held.value : at;
}
