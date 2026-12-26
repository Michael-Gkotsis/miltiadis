/**
 * What the edge of the open pack cuts off a view (M16 plan T06).
 *
 * @remarks
 * Owns: how far a view reaches over each side of the pack, and the part of its circle that lies beyond.
 * Does not own: the words (`../ui/edge-notice.tsx`) or the view itself: calculations stop at the edge of the
 * open pack (`shared/worker-client`).
 * Runs in: Electron renderer. Pure.
 */
import {
  geodesicDirect,
  type Geodetic,
  type PackFrame,
  trueBearingFromDegrees,
} from '@miltiadis/domain';
import { gridPointOf } from '@/shared/lib/index.ts';

export type Side = 'north' | 'east' | 'south' | 'west';

/** UNITS: metres that are missing at each side that is reached; a side that is not reached is left out. */
export type Cuts = ReadonlyMap<Side, number>;

/** What is missing of the views of `radiusM` round `places`, the most of all at each side. */
export function cutsOf(frame: PackFrame, places: readonly Geodetic[], radiusM: number): Cuts {
  const cuts = new Map<Side, number>();
  for (const at of places) {
    const place = gridPointOf(frame, at);
    // A place off the pack has no view at all.
    if (place === null) continue;
    const [eastM, northM] = [place.xMm / 1000, place.yMm / 1000];
    const room = {
      north: frame.heightM - northM,
      east: frame.widthM - eastM,
      south: northM,
      west: eastM,
    };
    for (const side of ['north', 'east', 'south', 'west'] as const) {
      const missing = radiusM - room[side];
      if (missing > (cuts.get(side) ?? 0)) cuts.set(side, missing);
    }
  }
  return cuts;
}

/** UNITS: degrees between two points of the circle. */
const STEP_DEG = 3;

/** The circle of `radiusM` round `at`, closed. */
function circleOf(at: Geodetic, radiusM: number): readonly Geodetic[] {
  const points: Geodetic[] = [];
  for (let deg = 0; deg <= 360; deg += STEP_DEG) {
    const found = geodesicDirect(at, trueBearingFromDegrees(deg), radiusM);
    if (found.ok) points.push(found.value);
  }
  return points;
}

/** The parts of the circle of `radiusM` round `at` that lie beyond the pack, as lines. */
export function arcsBeyond(
  frame: PackFrame,
  at: Geodetic,
  radiusM: number,
): readonly (readonly Geodetic[])[] {
  if (cutsOf(frame, [at], radiusM).size === 0) return [];
  const arcs: Geodetic[][] = [];
  let arc: Geodetic[] = [];
  for (const point of circleOf(at, radiusM)) {
    if (gridPointOf(frame, point) === null) arc.push(point);
    else {
      if (arc.length > 1) arcs.push(arc);
      arc = [];
    }
  }
  if (arc.length > 1) arcs.push(arc);
  return arcs;
}

/**
 * All ground that the views from `places` need when the edge cuts one of them off: each place with the circle that
 * its view reaches, those that are cut off first. A pack that holds all of it gives every view whole. Empty where no
 * view is cut off.
 */
export function groundOfViews(
  frame: PackFrame,
  places: readonly Geodetic[],
  radiusM: number,
): readonly Geodetic[] {
  const isCut = (at: Geodetic): boolean => cutsOf(frame, [at], radiusM).size > 0;
  const cut = places.filter(isCut);
  if (cut.length === 0) return [];
  const whole = places.filter((at) => !isCut(at));
  return [...cut, ...whole].flatMap((at) => [at, ...circleOf(at, radiusM)]);
}
