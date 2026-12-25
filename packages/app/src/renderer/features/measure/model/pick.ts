/**
 * What of the drawings lies under a place of the map (M1 plan 8).
 *
 * @remarks
 * Owns: which drawing, point or leg a press means, and where the next leg starts.
 * Does not own: how near counts as under (`../lib/under-pointer.ts`) or what is done with it (`selecting.ts`,
 * `editing.ts`).
 * Runs in: Electron renderer.
 */
import type { Geodetic } from '@miltiadis/domain';
import { isSamePlace, nearestPoint, pathsOf, type Leg, type PointOf } from '../lib/shape.ts';
import { bendUnder, drawingUnder, legUnder, pointUnder } from '../lib/under-pointer.ts';
import type { Desk } from './desk.ts';
import type { Drawings } from './drawings-part.ts';
import { isOff } from './in-groups.ts';
import { isPath } from './kinds.ts';
import type { MeasureState, Target } from './measure-state.ts';
import type { Measurement } from './measurement.ts';

export interface Pick {
  /** What can be seen under a place of the map: a point of a drawing, or its line. */
  readonly under: (at: Geodetic) => Target | null;
  /** The line of a distance that runs under a place: its own (0) or a branch. */
  readonly wayUnder: (at: Geodetic) => { readonly id: number; readonly path: number } | null;
  /** What a drag from `at` would bend: the handle of a bent leg that is shown, or any leg in turn. */
  readonly bendAt: (at: Geodetic) => (Leg & { readonly id: number }) | null;
  /** Where a leg starts when no place is given: only on a distance that can be seen. */
  readonly nextLeg: () => PointOf | undefined;
  /** The point of a distance that a new leg near `at` starts from: the chosen one, else the nearest. */
  readonly startNear: (at: Geodetic) => PointOf | undefined;
  /** Whether the drawing exists, is not hidden and its layer is on. */
  readonly isShownOnMap: (id: number) => boolean;
  /** The rings that are chosen, while they can be seen and changed. */
  readonly chosenRings: () => Measurement | undefined;
}

/** The same with the lists that the other parts of the session read. */
export interface Picking extends Pick {
  /** The drawings that can be seen, in the order they are drawn in. */
  readonly seen: () => Drawings;
  /** The shown one first, then from the top down, so that of two in the same place it is the one that is meant. */
  readonly seenFirst: () => Drawings;
}

/** Where a leg would be added without a pointer to say where, if there is a finished distance. */
function extendable(state: MeasureState): PointOf | undefined {
  const { draft, committed, shownId, picked, end } = state;
  if (draft.points.length > 0) return undefined;
  const shown = committed.find(({ id }) => id === shownId);
  const found =
    shown !== undefined && isPath(shown.kind)
      ? shown
      : committed.findLast(({ kind }) => isPath(kind));
  if (found === undefined) return undefined;
  if (picked?.id === found.id && picked.at !== undefined) return { id: found.id, at: picked.at };
  if (end?.id === found.id) return end;
  const at = found.points.at(-1);
  return at === undefined ? undefined : { id: found.id, at };
}

const pickOf = (found: Measurement | undefined): Target | undefined =>
  found === undefined ? undefined : { id: found.id };

export function createPicking({ map, store, find, isLocked }: Desk): Picking {
  /** A drawing that is hidden, or whose layer is switched off, takes nothing from the pointer. */
  const isSeen = (drawing: Measurement): boolean =>
    !isOff(store.getState(), drawing) &&
    map.isGroupVisible(drawing.kind === 'rings' ? 'range-rings' : 'measure');

  const seen = (): Drawings => store.getState().committed.filter(isSeen);
  const nextLeg = (): PointOf | undefined => {
    const state = store.getState();
    return extendable({ ...state, committed: state.committed.filter(isSeen) });
  };
  const seenFirst = (): Drawings => {
    const { shownId } = store.getState();
    return seen()
      .toReversed()
      .toSorted((a, b) => Number(b.id === shownId) - Number(a.id === shownId));
  };

  const under = (at: Geodetic): Target | null => {
    const ordered = seenFirst();
    return (
      pointUnder(map.camera, ordered, at) ?? pickOf(drawingUnder(map.camera, ordered, at)) ?? null
    );
  };
  return {
    seen,
    seenFirst,
    under,
    nextLeg,
    isShownOnMap(id) {
      const found = find(id);
      return found !== undefined && isSeen(found);
    },
    wayUnder(at) {
      const target = under(at);
      const found = store.getState().committed.find(({ id }) => id === target?.id);
      if (found === undefined || !isPath(found.kind)) return null;
      const point = target?.at;
      if (point !== undefined) {
        const path = pathsOf(found).findIndex((points) =>
          points.some((each) => isSamePlace(each, point)),
        );
        return path < 0 ? null : { id: found.id, path };
      }
      const leg = legUnder(map.camera, [found], at);
      if (leg === undefined) return null;
      const path = pathsOf(found).findIndex((points) =>
        points.some((b, i) => b === leg.b && points[i - 1] === leg.a),
      );
      return path < 0 ? null : { id: found.id, path };
    },
    bendAt(at) {
      const { isBending, shownId } = store.getState();
      const seen = seenFirst().filter(({ id, kind }) => isPath(kind) && !isLocked(id));
      const shown = seen.filter(({ id }) => id === shownId);
      const handle = bendUnder(map.camera, shown, at);
      return handle ?? (isBending ? legUnder(map.camera, seen, at) : undefined) ?? null;
    },
    startNear(at) {
      const { committed, shownId, picked } = store.getState();
      const distances = committed.filter((each) => isPath(each.kind) && isSeen(each)).toReversed();
      const chosen = distances.find(({ id }) => id === picked?.id);
      if (chosen !== undefined && picked?.at !== undefined) {
        return { id: chosen.id, at: picked.at };
      }
      if (chosen !== undefined) return nearestPoint([chosen], at);
      const shown = distances.filter(({ id }) => id === shownId);
      return nearestPoint([...shown, ...distances], at);
    },
    chosenRings() {
      const { committed, picked } = store.getState();
      return committed.find((each) => {
        return (
          each.kind === 'rings' && each.id === picked?.id && isSeen(each) && !isLocked(each.id)
        );
      });
    },
  };
}
