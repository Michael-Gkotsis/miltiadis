/**
 * The radii of range rings: typed, and stepped by a slider or the mouse wheel.
 *
 * @remarks
 * Owns: the text form (whole metres separated by commas or spaces), the round radii that a step stops
 * at and which ring a place is in.
 * Does not own: the limits' home, which is the setting `map.rings.radiiM` in domain.
 * Runs in: Electron renderer.
 */
import { geodesicInverse, SettingSchemas, type Geodetic } from '@miltiadis/domain';
import type { Ring } from '../model/measurement.ts';

/** As many as the setting takes. */
export const MAX_RINGS = 8;

/** The radii of `text`, or `null` when it is none that the setting takes. */
export function radiiOf(text: string): number[] | null {
  const parts = text.split(/[\s,;]+/).filter((part) => part !== '');
  if (parts.length === 0 || !parts.every((part) => /^\d+$/.test(part))) return null;
  const read = SettingSchemas['map.rings.radiiM'].safeParse(parts.map(Number));
  return read.success ? read.data : null;
}

/** UNITS: metres. Round radii from 10 m to 100 km, finer where they are small. */
export const RADIUS_STEPS_M: readonly number[] = (() => {
  const steps: number[] = [];
  const spans = [
    [1_000, 10],
    [5_000, 50],
    [20_000, 250],
    [100_000, 1_000],
  ] as const;
  let radiusM = 0;
  for (const [end, by] of spans) {
    while (radiusM < end) {
      radiusM += by;
      steps.push(radiusM);
    }
  }
  return steps;
})();

/** The number of the round radius nearest to `radiusM`. */
export function stepOf(radiusM: number): number {
  const after = RADIUS_STEPS_M.findIndex((step) => step >= radiusM);
  if (after === -1) return RADIUS_STEPS_M.length - 1;
  const [below = -Infinity, above = Infinity] = [RADIUS_STEPS_M[after - 1], RADIUS_STEPS_M[after]];
  return radiusM - below < above - radiusM ? after - 1 : after;
}

/** One notch of a wheel changes a radius by this share, and by one step at least. */
const NOTCH = 1.05;

/** `radiusM` after `notches` of the wheel, larger for a positive number. */
export function turned(radiusM: number, notches: number): number {
  if (notches === 0) return radiusM;
  const from = stepOf(radiusM);
  const to = stepOf(radiusM * NOTCH ** notches);
  const moved = to === from ? from + Math.sign(notches) : to;
  const last = RADIUS_STEPS_M.length - 1;
  return RADIUS_STEPS_M[Math.min(last, Math.max(0, moved))] ?? radiusM;
}

/** The number of the smallest of `rings` round `centre` that `at` is in, or -1. */
export function ringAround(rings: readonly Ring[], centre: Geodetic, at: Geodetic): number {
  const line = geodesicInverse(centre, at);
  if (!line.ok) return -1;
  let found = -1;
  for (const [i, { radiusM }] of rings.entries()) {
    const best = rings[found]?.radiusM ?? Infinity;
    if (radiusM >= line.value.distanceM && radiusM < best) found = i;
  }
  return found;
}
