/**
 * What the Drawings panel has in hand: the name being typed, the ticked rows and a call for the search.
 *
 * @remarks
 * Owns: these three, which the keys change also while the panel is closed.
 * Does not own: which drawings are chosen (`features/measure`) or what is typed into the search (`../ui`).
 * Runs in: Electron renderer, without the DOM.
 */
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { MeasureSession } from '@/features/measure/index.ts';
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

export const createListState = (): ListStore =>
  createStore<ListState>()(() => ({ renaming: null, ticked: [], isFindAsked: false }));

/** What a key acts on: what is chosen, else the kept line, the view or the drawing whose card is open. */
export function keysInHand(
  list: ListStore,
  session: MeasureSession,
  tools: TerrainTools,
): readonly string[] {
  const { kept, openLine, openView } = tools.store.getState();
  const isKept = (key: string): boolean => kept.some(({ id }) => keyOf('kept', id) === key);
  const chosen = [
    ...session.chosenIds().map((id) => keyOf('drawing', id)),
    ...(session.store.getState().isChoosingSeveral ? list.getState().ticked.filter(isKept) : []),
  ];
  if (chosen.length > 0) return chosen;
  const open = openLine ?? openView;
  if (open !== null) return [keyOf('kept', open)].filter(isKept);
  return session
    .inHand()
    .filter(session.isShownOnMap)
    .map((id) => keyOf('drawing', id));
}
