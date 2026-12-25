/**
 * The keyboard shortcuts of the application, in one place (M1 plan 8).
 *
 * @remarks
 * Owns: which key press is which shortcut, and where a key belongs to a field, a dialog or a menu.
 * Does not own: what a shortcut does (the slice that listens) or its words (the help,
 * `widgets/map-canvas/ui/shortcuts-help.tsx`).
 * Runs in: Electron renderer.
 *
 * A listener asks `shortcutOf` and never looks at the event's key itself. So a new shortcut needs a
 * row here, and the help does not compile until it has words for it.
 *
 * `docs/design/keys.md` lists every key of the whole product, with those that later milestones take: a
 * new one is written there first.
 *
 * MapLibre's own keys (arrows, `+`, `-`) are not here; the help lists them by hand.
 */

/** A letter by its place (`code`), so that a Greek layout has it too; a named key by its name. */
type Press = { readonly ctrl?: true; readonly shift?: true; readonly anyShift?: true } & (
  { readonly code: string } | { readonly key: string }
);

const SHORTCUTS = {
  select: [{ code: 'KeyV' }],
  distance: [{ code: 'KeyD' }],
  bearing: [{ code: 'KeyN' }],
  area: [{ code: 'KeyA' }],
  rings: [{ code: 'KeyC' }],
  text: [{ code: 'KeyT' }],
  draw: [{ code: 'KeyX' }],
  freehand: [{ code: 'KeyQ' }],
  marker: [{ code: 'KeyM' }],
  sight: [{ code: 'KeyL' }],
  profile: [{ code: 'KeyP' }],
  view: [{ code: 'KeyS' }],
  finish: [{ key: 'Enter', anyShift: true }],
  undoPoint: [{ key: 'Backspace' }],
  // While something is being drawn, its last point goes instead (`features/measure`).
  undo: [{ code: 'KeyZ', ctrl: true }],
  redo: [
    { code: 'KeyY', ctrl: true },
    { code: 'KeyZ', ctrl: true, shift: true },
  ],
  saveFile: [{ code: 'KeyS', ctrl: true }],
  projects: [{ code: 'KeyO', ctrl: true }],
  print: [{ code: 'KeyP', ctrl: true }],
  duplicate: [{ code: 'KeyD', ctrl: true }],
  cancel: [{ key: 'Escape' }],
  addLeg: [{ code: 'KeyE' }],
  addPoint: [{ code: 'KeyI' }],
  curved: [{ code: 'KeyU' }],
  roads: [{ code: 'KeyH' }],
  bend: [{ code: 'KeyK' }],
  remove: [{ key: 'Delete' }],
  wholeMap: [{ code: 'KeyF' }],
  relief: [{ code: 'KeyZ' }],
  help: [{ key: 'F1' }, { key: '?', anyShift: true }],
} as const satisfies Readonly<Record<string, readonly Press[]>>;

/** The shortcuts of the whole window: Ctrl+Alt with a letter, in a field too (`app/input-rules.ts`). */
export const WINDOW_SHORTCUTS = {
  diagnostics: 'KeyD',
  overlay: 'KeyP',
} as const;

export type Shortcut = keyof typeof SHORTCUTS;
export type WindowShortcut = keyof typeof WINDOW_SHORTCUTS;

/** What has the keyboard to itself while it has focus; a switch takes no letters. */
const TAKEN =
  'input:not([type="checkbox"]), textarea, [contenteditable], [role="dialog"], [role="menu"]';

const isPress = (event: KeyboardEvent, press: Press): boolean =>
  event.ctrlKey === (press.ctrl ?? false) &&
  (press.anyShift === true || event.shiftKey === (press.shift ?? false)) &&
  ('code' in press ? event.code === press.code : event.key === press.key);

/** The shortcut that `event` is, or null: also when something else took it or has the keyboard. */
export function shortcutOf(event: KeyboardEvent): Shortcut | null {
  const { target } = event;
  if (event.defaultPrevented || event.metaKey || event.altKey) return null;
  if (!(target instanceof Element) || target.closest(TAKEN) !== null) return null;
  for (const [name, presses] of Object.entries(SHORTCUTS)) {
    // SAFETY: the entries of the table have the names of the table.
    if (presses.some((press) => isPress(event, press))) return name as Shortcut;
  }
  return null;
}
