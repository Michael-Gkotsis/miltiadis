/**
 * What the parts of the measure session share: the map, the state and the ways to change both at once.
 *
 * @remarks
 * Owns: writing a change of the drawings together with what it means for what is chosen.
 * Does not own: the drawings (`drawings.ts`) or the state's shape (`measure-state.ts`).
 * Runs in: Electron renderer.
 *
 * The state of the session holds the present drawings too. They come into it here and nowhere else, in one
 * step with the rest, so that nobody sees a chosen drawing that is no longer in the list.
 */
import type { StoreApi } from 'zustand/vanilla';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import type { DrawingsState, DrawingsStore } from './drawings.ts';
import { withoutBlanks, type Drawings } from './drawings-part.ts';
import { isHeld } from './in-groups.ts';
import type { MeasureState } from './measure-state.ts';
import type { Measurement } from './measurement.ts';

/** What else of the state changes with the drawings. */
export type Beside = Partial<MeasureState>;
type BesideOf = (drawn: DrawingsState) => Beside;

export interface Desk {
  readonly map: MapAdapter;
  readonly store: StoreApi<MeasureState>;
  readonly drawings: DrawingsStore;
  readonly find: (id: number | null | undefined) => Measurement | undefined;
  /** Whether it, or its group, is kept from changes. */
  readonly isLocked: (id: number | null | undefined) => boolean;
  /** Puts `next` in the place of the list, as one step of the undo. */
  readonly setList: (next: Drawings, beside?: Beside, key?: string | null) => void;
  /** Changes one drawing, unless it is locked. */
  readonly change: (id: number, to: (drawing: Measurement) => Measurement, key?: string) => void;
  /** Takes texts that were never written off the list, but that of `but`, and sets `beside`. */
  readonly tidy: (beside: Beside, but?: number | null) => void;
  /** Runs `act`, which changes the drawings once; `beside` of the drawings after it changes with them. */
  readonly together: (act: () => void, beside: BesideOf) => void;
}

export function createDesk(
  map: MapAdapter,
  store: StoreApi<MeasureState>,
  drawings: DrawingsStore,
): Desk {
  let staged: BesideOf | null = null;
  drawings.store.subscribe((drawn) => {
    store.setState({ ...staged?.(drawn), ...drawn });
  });
  const together: Desk['together'] = (act, beside) => {
    staged = beside;
    act();
    staged = null;
  };
  const find: Desk['find'] = (id) => store.getState().committed.find((each) => each.id === id);
  const isLocked: Desk['isLocked'] = (id) => {
    const found = find(id);
    return found !== undefined && isHeld(store.getState().groups, found);
  };
  const setList: Desk['setList'] = (committed, beside = {}, key = null) => {
    together(
      () => {
        drawings.apply({ recipe: ({ ownTypes }) => ({ committed, ownTypes }), key });
      },
      () => beside,
    );
  };
  return {
    map,
    store,
    drawings,
    find,
    isLocked,
    setList,
    change(id, to, key) {
      const { committed } = store.getState();
      const next = committed.map((each) => (each.id === id && !isLocked(id) ? to(each) : each));
      setList(next, {}, key);
    },
    tidy(beside, but) {
      together(
        () => {
          drawings.refine((committed) => withoutBlanks(committed, but));
        },
        () => beside,
      );
    },
    together,
  };
}
