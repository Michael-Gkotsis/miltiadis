/**
 * Which card of the bar at the top is open (`docs/plans/top-bar.md`).
 *
 * @remarks
 * Owns: the one open card of the window, and opening and closing it.
 * Does not own: what a card holds or how it looks (`widgets/top-bar`, `shared/ui/word-bar`).
 * Runs in: Electron renderer.
 *
 * It is one value of the module, as the commands are: a key, the guide and a tool that is taken up open and
 * close the cards without knowing the bar.
 */
import { createStore, type StoreApi } from 'zustand/vanilla';

export type CardId = 'project' | 'draw' | 'measure' | 'view' | 'data' | 'export';

/** The id of the button of the bar that opens the lists: a panel that is closed gives it the focus. */
export const PANEL_BUTTON = 'lists-button';

export const cardOnShow: StoreApi<{ readonly id: CardId | null }> = createStore<{
  readonly id: CardId | null;
}>()(() => ({ id: null }));

/** Opens `id` in the place of another, or closes what is open. */
export const showCard = (id: CardId | null): void => {
  if (cardOnShow.getState().id !== id) cardOnShow.setState({ id });
};
/** Opens `id`, or closes it if it is the open one. */
export const toggleCard = (id: CardId): void => {
  showCard(cardOnShow.getState().id === id ? null : id);
};
