/**
 * What a drag holds of finished drawings: a point, a leg that bends, or whole drawings.
 *
 * @remarks
 * Owns: where it is while it is held, and keeping or leaving it at the end.
 * Does not own: telling a drag from a tap (`../ui/use-input.ts`) or drawing something new (`drafting.ts`).
 * Runs in: Electron renderer.
 */
import type { Geodetic } from '@miltiadis/domain';
import { carried } from '../lib/changes.ts';
import { viaOf } from '../lib/course.ts';
import { JOIN_PX, joined } from '../lib/join.ts';
import type { Leg } from '../lib/shape.ts';
import type { Arranging } from './arranging.ts';
import type { Desk } from './desk.ts';
import type { Joining } from './joining.ts';
import { shownOf } from './measure-state.ts';
import type { Pick } from './pick.ts';
import type { Selecting } from './selecting.ts';

export interface Holding {
  /**
   * Holds the point at `from` of the shown drawing at `to`, or at the point it joins there, until
   * `endMove` keeps or reverts it.
   */
  readonly move: (from: Geodetic, to: Geodetic, reachPx?: number) => void;
  readonly endMove: (isKept: boolean) => void;
  /** Holds a leg of the drawing `id` bent through `at` until `endBend` keeps or reverts it. */
  readonly bend: (id: number, leg: Leg & { readonly share?: number }, at: Geodetic) => void;
  readonly endBend: (isKept: boolean) => void;
  /** Holds the chosen drawings as far from their places as `to` is from `from`, until `endCarry`. */
  readonly carry: (from: Geodetic, to: Geodetic) => void;
  readonly endCarry: (isKept: boolean) => void;
}

export function createHolding(
  { map, store, find, isLocked, change }: Desk,
  { movedTo }: Joining,
  { isShownOnMap }: Pick,
  { chosenIds }: Selecting,
  { alter }: Arranging,
): Holding {
  return {
    move(from, at, reachPx = JOIN_PX) {
      const shown = find(store.getState().shownId);
      if (shown === undefined || isLocked(shown.id)) return;
      store.setState({ moving: { from, to: movedTo(shown, from, at, reachPx) } });
    },
    endMove(isKept) {
      const { moving, picked, end } = store.getState();
      const shown = shownOf(store.getState());
      if (moving === null || shown === undefined) {
        store.setState({ moving: null });
        return;
      }
      if (isKept) change(shown.id, () => shown);
      store.setState({
        moving: null,
        ...(isKept && picked?.at !== undefined ? { picked: { id: shown.id } } : {}),
        ...(isKept && end?.id === shown.id ? { end: null } : {}),
      });
    },
    bend(id, { a, b, share = 0.5 }, at) {
      const via = viaOf({ a, b }, share, at);
      // Back at the middle of the straight leg, it is straight again.
      const middle = { latDeg: (a.latDeg + b.latDeg) / 2, lonDeg: (a.lonDeg + b.lonDeg) / 2 };
      const isStraight = joined(map.camera, [middle], via, JOIN_PX) !== via;
      store.setState({ shownId: id, picked: { id }, bent: { a, b, via: isStraight ? null : via } });
    },
    endBend(isKept) {
      const { bent } = store.getState();
      const shown = shownOf(store.getState());
      if (isKept && bent !== null && shown !== undefined) change(shown.id, () => shown);
      store.setState({ bent: null });
    },
    carry(from, to) {
      store.setState({ carrying: { from, to } });
    },
    endCarry(isKept) {
      const { carrying } = store.getState();
      store.setState({ carrying: null });
      if (!isKept || carrying === null) return;
      // What cannot be seen is not moved unseen.
      alter(chosenIds().filter(isShownOnMap), (each) => carried(each, carrying.from, carrying.to));
    },
  };
}
