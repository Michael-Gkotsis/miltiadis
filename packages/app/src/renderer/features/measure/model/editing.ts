/**
 * What is changed of one drawing: its parts, its points and whether it is there.
 *
 * @remarks
 * Owns: taking drawings, legs and points out, putting a point in, and what is then still chosen.
 * Does not own: how a shape changes (`../lib/shape.ts`, `../lib/course.ts`) or changes of several at once
 * (`arranging.ts`).
 * Runs in: Electron renderer.
 */
import type { Geodetic } from '@miltiadis/domain';
import { split } from '../lib/course.ts';
import { legsOf, withoutLeg, withoutPoint, type PointOf } from '../lib/shape.ts';
import { legUnder } from '../lib/under-pointer.ts';
import type { Arranging } from './arranging.ts';
import type { Desk } from './desk.ts';
import { isPath } from './kinds.ts';
import { NONE_CHOSEN } from './measure-state.ts';
import type { Measurement } from './measurement.ts';
import type { Picking } from './pick.ts';

export type Change = Partial<
  Pick<
    Measurement,
    | 'label'
    | 'labelStyle'
    | 'paint'
    | 'look'
    | 'hasFigures'
    | 'extent'
    | 'marker'
    | 'rings'
    | 'shape'
    | 'bends'
    | 'groupId'
    | 'typeId'
    | 'isLocked'
  >
>;

export interface Editing {
  readonly remove: (id: number) => void;
  /** Takes out one leg; the drawing goes with its last one. */
  readonly removeLeg: (id: number, leg: number) => void;
  /** Removes what is lit up, a leg or a drawing, else the shown drawing while its layer is on. */
  readonly removeShown: () => void;
  readonly update: (id: number, change: Change) => void;
  readonly setHidden: (id: number, isHidden: boolean) => void;
  /** The same for several, as one step. */
  readonly hide: (ids: readonly number[], isHidden: boolean) => void;
  /** Puts a point on the leg that runs under `at` and chooses it; false where no distance does. */
  readonly addPoint: (at: Geodetic) => boolean;
  /** Takes a point out, so that its two legs are one; nothing where `canTakeOut` says no. */
  readonly takeOut: (point: PointOf) => void;
  readonly canTakeOut: (point: PointOf) => boolean;
}

export function createEditing(
  { map, store, find, isLocked, setList, change }: Desk,
  { under, seenFirst, isShownOnMap }: Picking,
  arrange: Arranging,
): Editing {
  const hide = (ids: readonly number[], isHidden: boolean): void => {
    const { committed, shownId, typingId, several } = store.getState();
    const its = new Set(ids);
    const isGone = (id: number | null): boolean => isHidden && id !== null && its.has(id);
    // A lock keeps a drawing as it is; to put it out of sight changes nothing of it.
    setList(
      committed.map((each) => (its.has(each.id) ? { ...each, isHidden } : each)),
      {
        ...(isGone(shownId) ? NONE_CHOSEN : {}),
        several: several.filter((id) => !isGone(id)),
        ...(isGone(typingId) ? { typingId: null } : {}),
      },
    );
  };
  const remove = (id: number): void => {
    const { committed, shownId, onto } = store.getState();
    const drawing = find(id);
    if (drawing === undefined || isLocked(id)) return;
    setList(
      committed.filter((measurement) => measurement.id !== id),
      {
        hinted: null,
        ...(shownId === id ? NONE_CHOSEN : {}),
        ...(onto?.id === id ? { onto: null } : {}),
      },
    );
  };
  const removeLeg = (id: number, leg: number): void => {
    const found = find(id);
    if (found === undefined || isLocked(id)) return;
    const left = withoutLeg(found, leg);
    if (left === null) {
      remove(id);
      return;
    }
    change(id, () => left);
    const { picked, end } = store.getState();
    store.setState({
      hinted: null,
      ...(picked?.id === id ? { picked: { id } } : {}),
      ...(end?.id === id ? { end: null } : {}),
    });
  };
  return {
    remove,
    removeLeg,
    removeShown() {
      const { shownId, picked, hinted, several } = store.getState();
      if (hinted === null && several.length > 0) {
        arrange.remove(several.filter(isShownOnMap));
        return;
      }
      const chosen = picked ?? (shownId === null ? null : { id: shownId });
      const target = hinted ?? (chosen !== null && isShownOnMap(chosen.id) ? chosen : null);
      if (target?.leg !== undefined) removeLeg(target.id, target.leg);
      else if (target !== null) remove(target.id);
    },
    update(id, changes) {
      const found = find(id);
      const key = `${String(id)} ${Object.keys(changes).join(' ')}`;
      if (found?.isLocked === true && changes.isLocked === false) arrange.lock([id], false);
      else change(id, (measurement) => ({ ...measurement, ...changes }), key);
    },
    setHidden(id, isHidden) {
      hide([id], isHidden);
    },
    hide,
    addPoint(at) {
      if (store.getState().draft.points.length > 0 || under(at)?.at !== undefined) return false;
      const seen = seenFirst().filter(({ kind }) => isPath(kind));
      const leg = legUnder(map.camera, seen, at);
      if (leg === undefined || isLocked(leg.id)) return false;
      change(leg.id, (it) => split(it, leg.index, leg.share));
      const made = find(leg.id);
      const point = made === undefined ? undefined : legsOf(made)[leg.index]?.b;
      store.setState({
        ...NONE_CHOSEN,
        shownId: leg.id,
        isBending: false,
        picked: { id: leg.id, ...(point === undefined ? {} : { at: point }) },
      });
      return true;
    },
    takeOut({ id, at }) {
      change(id, (it) => withoutPoint(it, at) ?? it);
      const { end } = store.getState();
      store.setState({ picked: { id }, hinted: null, ...(end?.id === id ? { end: null } : {}) });
    },
    canTakeOut({ id, at }) {
      const found = find(id);
      return found !== undefined && !isLocked(id) && withoutPoint(found, at) !== null;
    },
  };
}
