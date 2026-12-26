/**
 * What the shortcuts do now: the commands that the parts of the window offer (ADR-0087).
 *
 * @remarks
 * Owns: the one listener for them, who does what a shortcut stands for, and the short line that says what
 * a command did or why it did nothing.
 * Does not own: the keys (`keymap.ts`), the acts (the slice that offers them), or the keys that belong to
 * what is being drawn, which has a listener of its own on the document and so comes first.
 * Runs in: Electron renderer.
 * Pattern: Command (STD-PAT-02).
 *
 * A part offers its commands while it is on the page. So a key, an entry of the search box and a button
 * do the same, and the search box lists only what can be done. It is one value of the module, since the
 * window has one keyboard.
 */
import { useEffect, useEffectEvent } from 'react';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { shortcutOf } from './keymap.ts';
import type { Shortcut } from './shortcuts.ts';

/**
 * Does it, and gives the words for the short line where the effect may not be seen or there was none.
 * `digit` is that of the key, 0 without one.
 */
type Act = (digit: number) => string | undefined;
export type Commands = Readonly<Partial<Record<Shortcut, Act>>>;

/** The short line: `count` tells the same words said again from words that still stand. */
interface Said {
  readonly text: string;
  readonly count: number;
}

/** Who offers what now; read it with `useCommandOf` or `offeredCommands`. */
export const offered = createStore<ReadonlyMap<Shortcut, readonly Act[]>>()(() => new Map());
export const said: StoreApi<Said> = createStore<Said>()(() => ({ text: '', count: 0 }));

/** Puts `text` in the short line; an empty one clears it. */
export const say = (text: string): void => {
  said.setState(({ count }) => ({ text, count: count + 1 }));
};

/** What can be done now. */
export const offeredCommands = (): readonly Shortcut[] => [...offered.getState().keys()];

/** Does what `shortcut` stands for; false where nobody offers it. */
export function runCommand(shortcut: Shortcut, digit = 0): boolean {
  const act = offered.getState().get(shortcut)?.at(-1);
  if (act === undefined) return false;
  // Also without words: what was said of the command before must not stand beside this one.
  say(act(digit) ?? '');
  return true;
}

/** Held down, these go on; every other key acts once. */
const GO_ON: readonly Shortcut[] = ['undo', 'redo'];

/** Text that is marked, such as a figure in a card, is copied as everywhere. */
const isOfText = (shortcut: Shortcut): boolean =>
  (shortcut === 'copy' || shortcut === 'cut') && window.getSelection()?.isCollapsed === false;

function onKey(event: KeyboardEvent): void {
  // Alone it would open the hidden menu bar of the window, which moves the map and takes the next key.
  if (event.key === 'Alt') event.preventDefault();
  const shortcut = shortcutOf(event);
  if (shortcut === null || !offered.getState().has(shortcut) || isOfText(shortcut)) return;
  event.preventDefault();
  if (event.repeat && !GO_ON.includes(shortcut)) return;
  runCommand(shortcut, Number(/^Digit(\d)$/.exec(event.code)?.[1] ?? 0));
}

/** Offers `commands` until the returned function is called; of two for one shortcut the later one acts. */
export function offerCommands(commands: Commands): () => void {
  // SAFETY: the keys of a record of these names.
  const entries = Object.entries(commands) as [Shortcut, Act][];
  const change = (to: (acts: readonly Act[], act: Act) => readonly Act[]): void => {
    const next = new Map(offered.getState());
    for (const [shortcut, act] of entries) {
      const acts = to(next.get(shortcut) ?? [], act);
      if (acts.length > 0) next.set(shortcut, acts);
      else next.delete(shortcut);
    }
    offered.setState(next, true);
  };
  // Added again it is the same listener.
  window.addEventListener('keydown', onKey);
  change((acts, act) => [...acts, act]);
  return () => {
    change((acts, act) => acts.filter((each) => each !== act));
    if (offered.getState().size === 0) window.removeEventListener('keydown', onKey);
  };
}

/** Offers `commands` while the component is on the page; each act is the one of the last render. */
export function useCommands(commands: Commands): void {
  const run = useEffectEvent((shortcut: Shortcut, digit: number) => commands[shortcut]?.(digit));
  const names = Object.keys(commands).join(' ');
  useEffect(() => {
    if (names === '') return undefined;
    // SAFETY: the keys of a record of these names.
    const shortcuts = names.split(' ') as Shortcut[];
    return offerCommands(
      Object.fromEntries(
        shortcuts.map((shortcut) => [shortcut, (digit: number) => run(shortcut, digit)]),
      ),
    );
  }, [names]);
}
