/**
 * Where a point goes that is being placed or moved: on another, at a fixed angle, or where it is held.
 *
 * @remarks
 * Owns: which points it can join and which keys and buttons keep it from doing so.
 * Does not own: the reach on the screen (`../lib/join.ts`) or the steps of the angle (`../lib/fixed-angle.ts`).
 * Runs in: Electron renderer.
 */
import type { Geodetic } from '@miltiadis/domain';
import type { MapSettingsStore } from '@/shared/config/index.ts';
import { decimalYearOf } from '@/shared/lib/index.ts';
import { heldToStep } from '../lib/fixed-angle.ts';
import { JOIN_PX, joined, joinsOfDraft, joinsOfMove } from '../lib/join.ts';
import { isSamePlace, pathsOf } from '../lib/shape.ts';
import type { Desk } from './desk.ts';
import { isEdge, isOfOne, isOfTwo, isPath } from './kinds.ts';
import type { Measurement } from './measurement.ts';
import type { Picking } from './pick.ts';

export interface Join {
  /** Where the next point of the draft goes for `at`: on the point it joins, else there. */
  readonly join: (at: Geodetic, reachPx?: number) => Geodetic;
  /** Whether a point at `at` that is being placed or moved has joined another. */
  readonly isJoined: (at: Geodetic) => boolean;
}

export interface Joining extends Join {
  /** Where the point at `from` of `drawing` goes for `at`. */
  readonly movedTo: (
    drawing: Measurement,
    from: Geodetic,
    at: Geodetic,
    reachPx: number,
  ) => Geodetic;
}

/** The point that a leg to a point of `path` comes from: the one before it, or the next at the start. */
const neighbourOf = (path: readonly Geodetic[], index: number): Geodetic | undefined =>
  index === 0 ? path[1] : path[index - 1];

export function createJoining(
  { map, store, find }: Desk,
  { seen }: Picking,
  settings: MapSettingsStore,
): Joining {
  /** `at`, or the place that a point there goes to: on one of `joins`, else at a fixed angle. */
  const placed = (
    at: Geodetic,
    joins: readonly Geodetic[],
    from: Geodetic | undefined,
    reachPx: number,
  ): Geodetic => {
    const { isAltHeld, isJoinOff, isCtrlHeld, isAngleFixed } = store.getState();
    const on = isAltHeld || isJoinOff ? at : joined(map.camera, joins, at, reachPx);
    if (on !== at || from === undefined || !(isCtrlHeld || isAngleFixed)) return on;
    const { bearing: reference, system } = settings.store.getState();
    return heldToStep(from, at, { reference, system, decimalYear: decimalYearOf(new Date()) });
  };
  return {
    join(at, reachPx = JOIN_PX) {
      const { draft } = store.getState();
      const { tool, points, drag } = draft;
      const hasLegs = tool !== 'select' && !isOfOne(tool) && tool !== 'note';
      const from = drag === null ? points.at(-1) : neighbourOf(points, drag.index);
      return placed(at, joinsOfDraft(draft, seen()), hasLegs ? from : undefined, reachPx);
    },
    isJoined(at) {
      const { draft, moving, shownId } = store.getState();
      const shown = find(shownId);
      const joins =
        moving !== null && shown !== undefined
          ? joinsOfMove(shown, moving.from, seen())
          : joinsOfDraft(draft, seen());
      return joins.some((point) => isSamePlace(point, at));
    },
    movedTo(drawing, from, at, reachPx) {
      const joins = joinsOfMove(drawing, from, seen());
      const path = pathsOf(drawing).find((each) => each.some((point) => isSamePlace(point, from)));
      const index = path?.findIndex((point) => isSamePlace(point, from)) ?? 0;
      const { kind } = drawing;
      const hasLegs = isPath(kind) || isEdge(kind) || (isOfTwo(kind) && drawing.extent === null);
      const other = hasLegs ? neighbourOf(path ?? [], index) : drawing.points[0];
      const turnsAbout = other !== undefined && isSamePlace(other, from) ? undefined : other;
      return placed(at, joins, turnsAbout, reachPx);
    },
  };
}
