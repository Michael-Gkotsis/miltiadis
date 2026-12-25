/**
 * What the Drawings panel has in hand: the name being typed, the ticked rows and a call for the search.
 *
 * @remarks
 * Owns: these three, which the keys change also while the panel is closed.
 * Does not own: which drawings are chosen (`features/measure`) or what is typed into the search (`../ui`).
 * Runs in: Electron renderer, without the DOM.
 */
import { createStore, type StoreApi } from 'zustand/vanilla';
import { idOfChosen, type MeasureSession } from '@/features/measure/index.ts';
import type { TerrainTools } from '@/features/terrain-tools/index.ts';
import { keyOf } from './list-actions.ts';

export interface ListState {
  /** The key of the row, or the id of the group, whose name is being typed. */
  readonly renaming: string | null;
  /** Kept lines and views that are ticked; the drawings that are, the session knows. */
  readonly ticked: readonly string[];
  /** The search is to take the keyboard as soon as it is on the page. */
  readonly isFindAsked: boolean;
}
export type ListStore = StoreApi<ListState>;

/** The ticks go with the choosing of several, however that ends. */
export function createListState(session: MeasureSession): ListStore {
  const list = createStore<ListState>()(() => ({ renaming: null, ticked: [], isFindAsked: false }));
  session.store.subscribe(({ isChoosingSeveral }, before) => {
    if (before.isChoosingSeveral && !isChoosingSeveral) list.setState({ ticked: [] });
  });
  return list;
}

/** What a key acts on: what is chosen, else the drawing or the kept one whose card is open. */
export function keysInHand(
  list: ListStore,
  session: MeasureSession,
  tools: TerrainTools,
): readonly string[] {
  const state = session.store.getState();
  const { kept, openLine, openView } = tools.store.getState();
  const isKept = (key: string): boolean => kept.some(({ id }) => keyOf('kept', id) === key);
  const drawings = session.chosenIds().map((id) => keyOf('drawing', id));
  if (state.isChoosingSeveral) return [...drawings, ...list.getState().ticked.filter(isKept)];
  if (drawings.length > 0) return drawings;
  const shown = idOfChosen(state);
  if (shown !== null && session.isShownOnMap(shown)) return [keyOf('drawing', shown)];
  const open = openLine ?? openView;
  return open === null ? [] : [keyOf('kept', open)].filter(isKept);
}
