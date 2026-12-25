/**
 * Which points a point that is being placed or moved can join, and which of them it does.
 *
 * @remarks
 * Owns: how near joins, and the points that a drawing can meet: those of the other drawings, and its
 * own where the lines still make sense.
 * Does not own: the state of the tools (`../model`) or the mark on the map (`draw-live.ts`).
 * Runs in: Electron renderer.
 *
 * A joined point has exactly the place of the other one. Zooming in tells apart what lies closer.
 */
import type { Geodetic } from '@miltiadis/domain';
import type { MapCamera } from '@/shared/map-adapter/index.ts';
import { isEdge, isPath, isWords } from '../model/kinds.ts';
import type { Measurement } from '../model/measurement.ts';
import type { ToolState } from '../model/tool-machine.ts';
import { pixelOf } from './draw-live.ts';
import { gripsOf, movedAt } from './figures.ts';
import { isSamePlace } from './shape.ts';

/** Within this a mouse joins a point; a finger covers more of the map (`GRAB_PX`). */
export const JOIN_PX = 14;

/** The points of finished drawings; the place of a text marks nothing. */
const pointsOf = (drawings: readonly Measurement[]): readonly Geodetic[] =>
  drawings.filter(({ kind }) => !isWords(kind)).flatMap(gripsOf);

/** The points that the next point of `draft`, or the one that is dragged, can join. */
export function joinsOfDraft(
  { tool, points, drag }: ToolState,
  drawings: readonly Measurement[],
): readonly Geodetic[] {
  if (tool === 'select' || isWords(tool)) return [];
  const index = drag?.index ?? points.length;
  const beside = [points[index - 1], points[index + 1]];
  // The corners of an area stay apart; of a route, only the two ends of a leg.
  const apart = isEdge(tool) ? points.filter((_, i) => i !== index) : beside;
  const others = pointsOf(drawings).filter((at) => !apart.some((point) => isSamePlace(point, at)));
  if (isPath(tool)) {
    // A route may come back to its own points, but no leg may end where it starts.
    const own = points.filter(
      (at, i) => i !== index && !beside.some((point) => isSamePlace(point, at)),
    );
    return [...own, ...others];
  }
  // An area is closed at its first corner.
  const [first] = points;
  const isClosing = isEdge(tool) && drag === null && points.length >= 3;
  return isClosing && first !== undefined ? [first, ...others] : others;
}

/** The points that the point at `from` of the finished `moved` can join. */
export function joinsOfMove(
  moved: Measurement,
  from: Geodetic,
  drawings: readonly Measurement[],
): readonly Geodetic[] {
  if (isWords(moved.kind)) return [];
  return pointsOf(drawings).filter(
    (at) => !isSamePlace(at, from) && movedAt(moved, from, at) !== moved,
  );
}

/** The point of `joins` nearest to `at` within `reachPx`; `at` itself if there is none. */
export function joined(
  camera: MapCamera,
  joins: readonly Geodetic[],
  at: Geodetic,
  reachPx: number,
): Geodetic {
  const [x, y] = pixelOf(camera, at);
  let found = at;
  let least = reachPx;
  for (const point of joins) {
    const [px, py] = pixelOf(camera, point);
    const away = Math.hypot(px - x, py - y);
    if (away > least || (found !== at && away === least)) continue;
    least = away;
    found = point;
  }
  return found;
}
