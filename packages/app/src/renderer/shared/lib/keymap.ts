/**
 * The keys in use: the table of `shortcuts.ts` with the planner's own keys (ADR-0087).
 *
 * @remarks
 * Owns: the one keymap of the window, which listeners ask and every part that shows a key follows.
 * Does not own: the table and its rules (`shortcuts.ts`) or the settings that it comes from
 * (`shared/config/keymap-settings.ts`, its one writer).
 * Runs in: Electron renderer.
 *
 * It is one value of the module, since the window has one keyboard. A key is read here whenever it is
 * shown and never kept or written into a text, or it would stay behind when a planner changes it.
 */
import { useSyncExternalStore } from 'react';
import { createStore } from 'zustand/vanilla';
import {
  isLetter,
  pressesOf,
  shortcutIn,
  textOfPress,
  type OwnKeys,
  type Presses,
  type Shortcut,
} from './shortcuts.ts';

export interface Keymap {
  readonly own: OwnKeys;
  /** Off, a letter without `Ctrl` or `Alt` does nothing (WCAG 2.2, 2.1.4). */
  readonly hasLetters: boolean;
  /** Each shortcut with the keys that answer now. */
  readonly presses: Presses;
}

const store = createStore<Keymap>()(() => ({ own: {}, hasLetters: true, presses: pressesOf({}) }));

/** Takes the planner's keys, and whether letters answer, from the settings. */
export function setKeymap({ own, hasLetters }: Omit<Keymap, 'presses'>): void {
  const all = pressesOf(own);
  const presses = Object.fromEntries(
    Object.entries(all).map(([name, each]) => [
      name,
      hasLetters ? each : each.filter((press) => !isLetter(press)),
    ]),
    // SAFETY: the same names as before.
  ) as Record<Shortcut, Presses[Shortcut]>;
  store.setState({ own, hasLetters, presses });
}

/** The shortcut that `event` is, or null: also when something else took it or has the keyboard. */
export const shortcutOf = (event: KeyboardEvent): Shortcut | null =>
  shortcutIn(store.getState().presses, event);

/** The keymap in use, for a component that shows keys. */
export const useKeymap = (): Keymap => useSyncExternalStore(store.subscribe, store.getState);

/** Gives the text of the first key of a shortcut, such as `D`; undefined while it has none. */
export function useKeyOf(): (shortcut: Shortcut) => string | undefined {
  const { presses } = useKeymap();
  return (shortcut) => {
    const [first] = presses[shortcut];
    return first === undefined ? undefined : textOfPress(first);
  };
}
