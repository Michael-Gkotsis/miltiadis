/**
 * The shortcuts of the whole window: Ctrl+Alt with a letter, in a field too (`app/input-rules.ts`).
 *
 * @remarks
 * Owns: these two, apart from `shortcuts.ts`: the entry chunk needs them, and the rest comes with the
 * parts round the map.
 * Does not own: listening for them.
 * Runs in: Electron renderer.
 */
export const WINDOW_SHORTCUTS = {
  diagnostics: 'KeyD',
  overlay: 'KeyP',
} as const;
export type WindowShortcut = keyof typeof WINDOW_SHORTCUTS;
