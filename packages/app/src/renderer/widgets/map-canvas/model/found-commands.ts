/**
 * Finding a command by what was typed, and those that were used last (ADR-0087).
 *
 * @remarks
 * Owns: which commands fit and in what order, and the memory of the last ones, while the window is open.
 * Does not own: their names (`../ui/use-shortcut-words.ts`) or what they do (`shared/lib/keys/commands.ts`).
 * Runs in: Electron renderer.
 */
import { foldText, textFit, type Shortcut } from '@/shared/lib/index.ts';

const MOST_RECENT = 5;
let recent: readonly Shortcut[] = [];

/** Remembers a command that was taken from the search box. */
export const noteCommand = (shortcut: Shortcut): void => {
  recent = [shortcut, ...recent.filter((each) => each !== shortcut)].slice(0, MOST_RECENT);
};

export interface FoundCommand {
  readonly shortcut: Shortcut;
  /** As `textFit` gives it. */
  readonly fit: number;
}

/** Those of `offered` whose name fits `text`, the best first; without a text all, the last used first. */
export function foundCommands(
  offered: readonly Shortcut[],
  nameOf: (shortcut: Shortcut) => string,
  text: string,
): readonly FoundCommand[] {
  const wanted = foldText(text).trim();
  if (wanted === '') {
    const first = recent.filter((each) => offered.includes(each));
    const rest = offered.filter((each) => !first.includes(each));
    return [...first, ...rest].map((shortcut) => ({ shortcut, fit: 0 }));
  }
  return offered
    .flatMap((shortcut) => {
      const fit = textFit(foldText(nameOf(shortcut)), wanted);
      return fit === null ? [] : [{ shortcut, fit }];
    })
    .sort((a, b) => a.fit - b.fit);
}
