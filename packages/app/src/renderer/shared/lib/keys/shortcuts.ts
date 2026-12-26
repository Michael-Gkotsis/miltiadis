/**
 * The keyboard shortcuts of the application, in one place (M1 plan 8, ADR-0087).
 *
 * @remarks
 * Owns: which key each shortcut has when the application is new, what a planner's own keys make of
 * that, how a key is written, and where a key belongs to a field, a dialog or a menu.
 * Does not own: the keys in use (`keymap.ts`), what a shortcut does (the slice that listens) or its
 * words (the help, `widgets/map-canvas/ui/shortcuts-help.tsx`).
 * Runs in: Electron renderer.
 *
 * A slice offers what a shortcut does with `useCommands` of `commands.ts`; a listener of its own asks
 * `shortcutOf` of `keymap.ts` and never looks at the event's key itself. So a new shortcut needs a row
 * here, and the help does not compile until it has words for it.
 *
 * `docs/design/keys.md` lists every key of the whole product, with those that later milestones take: a
 * new one is written there first, by the rule for new keys that stands there.
 *
 * MapLibre's own keys (arrows, `+`, `-`) and `Space` held are not here; the help lists them by hand.
 */

/** A letter or a digit by its place (`code`), so that a Greek layout has it too; a named key by its name. */
export type Press = {
  readonly ctrl?: true;
  readonly alt?: true;
  readonly shift?: true;
  readonly anyShift?: true;
} & ({ readonly code: string } | { readonly key: string });

/** The first nine views that were kept. */
const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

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
  sight: [{ code: 'KeyW' }],
  profile: [{ code: 'KeyP' }],
  view: [{ code: 'KeyS' }],
  finish: [{ key: 'Enter', anyShift: true }],
  undoPoint: [{ key: 'Backspace' }],
  undo: [{ code: 'KeyZ', ctrl: true }],
  redo: [
    { code: 'KeyY', ctrl: true },
    { code: 'KeyZ', ctrl: true, shift: true },
  ],
  duplicate: [{ code: 'KeyD', ctrl: true }],
  group: [{ code: 'KeyG', ctrl: true }],
  hide: [{ code: 'KeyH', ctrl: true }],
  showAll: [{ code: 'KeyH', ctrl: true, shift: true }],
  showOnly: [{ code: 'KeyX', ctrl: true, shift: true }],
  saveFile: [{ code: 'KeyS', ctrl: true }],
  print: [{ code: 'KeyP', ctrl: true }],
  projects: [{ code: 'KeyO', ctrl: true }],
  studio: [{ key: 'F5' }],
  cancel: [{ key: 'Escape' }],
  addLeg: [{ code: 'KeyE' }],
  addPoint: [{ code: 'KeyI' }],
  curved: [{ code: 'KeyU' }],
  roads: [{ code: 'KeyH' }],
  bend: [{ code: 'KeyK' }],
  remove: [{ key: 'Delete' }],
  wholeMap: [{ code: 'KeyF' }],
  relief: [{ code: 'KeyZ' }],
  northUp: [{ code: 'KeyN', shift: true }],
  tilt: [{ code: 'KeyT', shift: true }],
  drawingsPanel: [{ code: 'Digit1', ctrl: true }],
  layersPanel: [{ code: 'Digit2', ctrl: true }],
  packPanel: [{ code: 'Digit3', ctrl: true }],
  viewsPanel: [{ code: 'Digit4', ctrl: true }],
  sidePanel: [{ code: 'KeyB', ctrl: true }],
  findDrawing: [{ code: 'KeyF', ctrl: true, shift: true }],
  find: [
    { code: 'KeyK', ctrl: true },
    { code: 'KeyF', ctrl: true },
  ],
  saveVersion: [{ code: 'KeyS', ctrl: true, shift: true }],
  newProject: [{ code: 'KeyN', ctrl: true }],
  openPack: [{ code: 'KeyO', ctrl: true, shift: true }],
  newPack: [{ code: 'KeyN', ctrl: true, shift: true }],
  export: [{ code: 'KeyE', ctrl: true }],
  bringIn: [{ code: 'KeyI', ctrl: true }],
  chooseAll: [{ code: 'KeyA', ctrl: true }],
  letGo: [{ code: 'KeyA', ctrl: true, shift: true }],
  cut: [{ code: 'KeyX', ctrl: true }],
  copy: [{ code: 'KeyC', ctrl: true }],
  paste: [{ code: 'KeyV', ctrl: true }],
  copyLook: [{ code: 'KeyC', ctrl: true, shift: true }],
  useLook: [{ code: 'KeyV', ctrl: true, shift: true }],
  lock: [{ code: 'KeyL', ctrl: true }],
  join: [{ code: 'KeyJ', ctrl: true }],
  giveType: [{ code: 'KeyT', ctrl: true }],
  toBack: [{ code: 'BracketLeft', ctrl: true }],
  toFront: [{ code: 'BracketRight', ctrl: true }],
  toLine: [{ code: 'KeyL', alt: true }],
  toArea: [{ code: 'KeyA', alt: true }],
  toCorridor: [{ code: 'KeyC', alt: true }],
  split: [{ code: 'KeyS', alt: true }],
  reverse: [{ code: 'KeyD', alt: true }],
  simplify: [{ code: 'KeyF', alt: true }],
  turn: [{ code: 'KeyT', alt: true }],
  resize: [{ code: 'KeyB', alt: true }],
  markAlong: [{ code: 'KeyM', alt: true }],
  chosenWhole: [{ code: 'KeyF', shift: true }],
  heights: [{ code: 'KeyZ', shift: true }],
  keepView: [{ code: 'KeyV', shift: true }],
  goToView: DIGITS.map((digit) => ({ code: `Digit${digit}` })),
  meaning: [{ code: 'KeyE', shift: true }],
  display: [{ code: 'KeyY', shift: true }],
  imageryLayer: [{ code: 'KeyI', shift: true }],
  hillshadeLayer: [{ code: 'KeyH', shift: true }],
  contoursLayer: [{ code: 'KeyC', shift: true }],
  landcoverLayer: [{ code: 'KeyL', shift: true }],
  slopesLayer: [{ code: 'KeyS', shift: true }],
  roadsLayer: [{ code: 'KeyR', shift: true }],
  waterLayer: [{ code: 'KeyW', shift: true }],
  buildingsLayer: [{ code: 'KeyB', shift: true }],
  namesLayer: [{ code: 'KeyP', shift: true }],
  gridLayer: [{ code: 'KeyG', shift: true }],
  drawingsLayer: [{ code: 'KeyM', shift: true }],
  ringsLayer: [{ code: 'KeyO', shift: true }],
  guide: [{ key: 'F1' }],
  help: [{ key: '?', anyShift: true }],
  // Commands of the bar and the search box that have no key.
  projectDetails: [],
  versions: [],
  picture: [],
  betterHeights: [],
  joinPacks: [],
  mapSheet: [],
} as const satisfies Readonly<Record<string, readonly Press[]>>;

export type Shortcut = keyof typeof SHORTCUTS;
export type Presses = Readonly<Record<Shortcut, readonly Press[]>>;

/** The tools that a key takes up; held, the key only borrows the tool. */
const TOOLS: readonly Shortcut[] = [
  'select',
  'distance',
  'bearing',
  'area',
  'rings',
  'text',
  'freehand',
  'marker',
  'sight',
  'profile',
  'view',
];
export const isToolShortcut = (shortcut: Shortcut | null): boolean =>
  shortcut !== null && TOOLS.includes(shortcut);

/** The planner's own keys, by shortcut, as the setting `keys.own` holds them: `KeyD`, `Ctrl+Shift+KeyD`. */
export type OwnKeys = Readonly<Record<string, string>>;
/** In `keys.own`: the shortcut has no key, since another took it. */
const NO_KEY = '';

// SAFETY: the keys of the table are the names of its type.
const NAMES = Object.keys(SHORTCUTS) as Shortcut[];
const [CTRL, ALT, SHIFT] = ['Ctrl+', 'Alt+', 'Shift+'];

/** A letter or a sign without `Ctrl` or `Alt`: what `keys.singleLetters` switches off. */
export const isPlain = (press: Press): boolean =>
  ('code' in press || press.key.length === 1) && press.ctrl !== true && press.alt !== true;
export const isPlainKey = (own: string): boolean => isPlain(pressOf(own));

/** `press` as `keys.own` holds it; undefined for a key that cannot be chosen. */
const ownTextOf = (press: Press): string | undefined => {
  if (!('code' in press)) return undefined;
  const held = [
    press.ctrl === true ? CTRL : '',
    press.alt === true ? ALT : '',
    press.shift === true ? SHIFT : '',
  ];
  return `${held.join('')}${press.code}`;
};

const pressOf = (own: string): Press => ({
  code: own.slice(own.lastIndexOf('+') + 1),
  ...(own.includes(CTRL) ? { ctrl: true } : {}),
  ...(own.includes(ALT) ? { alt: true } : {}),
  ...(own.includes(SHIFT) ? { shift: true } : {}),
});

const defaultOf = (shortcut: Shortcut): string | undefined => {
  const [first]: readonly Press[] = SHORTCUTS[shortcut];
  return first === undefined ? undefined : ownTextOf(first);
};

/** The same in every application, so that a slip can always be taken back. */
const SAME_EVERYWHERE: readonly Shortcut[] = ['undo', 'redo'];

/** Whether a planner may give `shortcut` another key: only what is on a letter, and neither undo nor redo. */
export const isChangeable = (shortcut: Shortcut): boolean =>
  defaultOf(shortcut)?.includes('Key') === true && !SAME_EVERYWHERE.includes(shortcut);

/** Close and reload in other applications: kept free, so that a slip or a habit does no harm. */
const KEPT_FREE: readonly string[] = ['Ctrl+KeyQ', 'Ctrl+KeyR', 'Ctrl+KeyW'];

/**
 * Whether the window would close or reload by `event`: it goes by the letter that the layout gives the key, and
 * by its place where that is no Latin one.
 */
export function closesOrReloads({
  ctrlKey,
  metaKey,
  code,
  key,
}: Pick<KeyboardEvent, 'ctrlKey' | 'metaKey' | 'code' | 'key'>): boolean {
  const place = /^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : code;
  return (ctrlKey || metaKey) && KEPT_FREE.includes(`${CTRL}${place}`);
}

/**
 * The key that `event` presses, as `keys.own` holds it; null for one that cannot be chosen: what is no
 * letter, `Ctrl` with `Alt` (AltGr on many keyboards), and `Alt` with `Shift`, by which Windows changes
 * the language that is typed.
 */
export function ownKeyOf(event: Pick<KeyboardEvent, ModifierName | 'code'>): string | null {
  const { code, ctrlKey, altKey, shiftKey, metaKey } = event;
  if (metaKey || (altKey && (ctrlKey || shiftKey)) || !/^Key[A-Z]$/.test(code)) return null;
  const own = `${ctrlKey ? CTRL : ''}${altKey ? ALT : ''}${shiftKey ? SHIFT : ''}${code}`;
  return KEPT_FREE.includes(own) ? null : own;
}
type ModifierName = 'ctrlKey' | 'altKey' | 'metaKey' | 'shiftKey';

/** What no planner's key may be: those kept free, and those of shortcuts that cannot be changed. */
const FIXED: ReadonlySet<string | undefined> = new Set([
  ...KEPT_FREE,
  ...NAMES.filter((name) => !isChangeable(name)).flatMap((name) =>
    SHORTCUTS[name].map((press) => ownTextOf(press)),
  ),
]);

/**
 * The keys of every shortcut with `own` in the place of the ones it names, all of them or without the
 * plain letters. A key that a planner has given away is no longer the key it was, also when a later
 * version gives it to something new.
 *
 * INVARIANT: no key is in it twice, whatever `own` holds: of two that name the same key, the first in
 * the table has it, and the other its first key again, or none.
 */
export function pressesOf(own: OwnKeys, hasLetters = true): Presses {
  const chosen = new Map<string, Shortcut>();
  for (const name of NAMES) {
    const mine = own[name];
    if (mine === undefined || mine === NO_KEY || !isChangeable(name)) continue;
    if (!chosen.has(mine) && !FIXED.has(mine)) chosen.set(mine, name);
  }
  const presses = NAMES.map((name): [Shortcut, readonly Press[]] => {
    const mine = own[name];
    const first: readonly Press[] = SHORTCUTS[name];
    let all: readonly Press[];
    if (mine !== undefined && chosen.get(mine) === name) all = [pressOf(mine)];
    else if (mine === NO_KEY && isChangeable(name)) all = [];
    else all = first.filter((press) => !chosen.has(ownTextOf(press) ?? NO_KEY));
    return [name, hasLetters ? all : all.filter((press) => !isPlain(press))];
  });
  // SAFETY: one entry for each name of the table.
  return Object.fromEntries(presses) as Presses;
}

/** Who has the key `text` now, other than `shortcut`. */
export const holderOf = (own: OwnKeys, shortcut: Shortcut, text: string): Shortcut | undefined => {
  const presses = pressesOf(own);
  return NAMES.find(
    (name) => name !== shortcut && presses[name].some((press) => ownTextOf(press) === text),
  );
};

/**
 * `own` with the key `text` for `shortcut`. Who had that key takes the one that `shortcut` had; if that
 * had none, its first key again, or none while another has it.
 */
export function withKey(own: OwnKeys, shortcut: Shortcut, text: string): OwnKeys {
  const holder = holderOf(own, shortcut, text);
  const [had] = pressesOf(own)[shortcut];
  // Also a name of another version gives the key up, or that version would find it twice.
  const next: Record<string, string> = Object.fromEntries(
    Object.entries(own).filter(([, key]) => key !== text),
  );
  next[shortcut] = text;
  if (holder !== undefined) {
    const first = defaultOf(holder) ?? NO_KEY;
    const isFree = first !== text && holderOf(next, holder, first) === undefined;
    next[holder] = (had === undefined ? undefined : ownTextOf(had)) ?? (isFree ? first : NO_KEY);
  }
  // Only what differs is kept, so that a shortcut left alone follows a later version.
  return Object.fromEntries(
    Object.entries(next).filter(([name, key]) => {
      const known = NAMES.find((each) => each === name);
      return known === undefined || defaultOf(known) !== key;
    }),
  );
}

/** The key that `shortcut` has when the application is new, as `keys.own` would hold it. */
export const defaultKeyOf = defaultOf;

const KEY_NAMES: Readonly<Record<string, string>> = {
  Escape: 'Esc',
  ' ': 'Space',
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
  PageUp: 'Page Up',
  PageDown: 'Page Down',
  BracketLeft: '[',
  BracketRight: ']',
};

/** A key as it stands on the keyboard, the same in every language: `D`, `Shift + D`, `Ctrl + Z`. */
export function textOfPress(press: Press): string {
  const place = 'code' in press ? press.code.replace(/^(Key|Digit)/, '') : press.key;
  const name = KEY_NAMES[place] ?? place;
  const held = [
    ...(press.ctrl === true ? ['Ctrl'] : []),
    ...(press.alt === true ? ['Alt'] : []),
    ...(press.shift === true ? ['Shift'] : []),
  ];
  return [...held, name].join(' + ');
}
export const textOfOwnKey = (own: string): string => textOfPress(pressOf(own));

/** What has the keyboard to itself while it has focus; a switch takes no letters. */
const TAKEN =
  'input:not([type="checkbox"], [type="radio"]), textarea, [contenteditable], [role="dialog"], [role="menu"]';

/** The guide, in which only its own key goes on: it closes it, also from its search field. */
const GUIDE = '[data-guide]';

const isPress = (event: KeyboardEvent, press: Press): boolean =>
  event.ctrlKey === (press.ctrl ?? false) &&
  event.altKey === (press.alt ?? false) &&
  (press.anyShift === true || event.shiftKey === (press.shift ?? false)) &&
  ('code' in press ? event.code === press.code : event.key === press.key);

/** The name in `presses` that `event` is, or null: also when something else has the keyboard. */
export function shortcutIn<Name extends string>(
  presses: Readonly<Record<Name, readonly Press[]>>,
  event: KeyboardEvent,
): Name | null {
  const { target } = event;
  if (event.defaultPrevented || event.metaKey) return null;
  if (!(target instanceof Element)) return null;
  // SAFETY: the keys of the table are the names of its type.
  const names = Object.keys(presses) as Name[];
  const found = names.find((name) => presses[name].some((press) => isPress(event, press))) ?? null;
  const isFree = target.closest(TAKEN) === null;
  return isFree || (found === 'guide' && target.closest(GUIDE) !== null) ? found : null;
}
