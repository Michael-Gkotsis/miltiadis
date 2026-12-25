/**
 * What the marks in double braces of a chapter stand for: the application's own words and keys.
 *
 * @remarks
 * Owns: finding a label among the application's messages and a key among its shortcuts, so that a chapter
 * cannot name a button or a key otherwise than the application does, in any language.
 * Does not own: the messages (`shared/i18n`) or the shortcuts (`shared/lib/shortcuts.ts`).
 * Runs in: Electron renderer.
 */
import type { GuideAction } from '@/shared/guide-door/index.ts';
import type { Shortcut, WindowShortcut } from '@/shared/lib/index.ts';

/** Gives the message `key` of `namespace` in the language in use; undefined when there is none. */
export type Messages = (namespace: string, key: string) => string | undefined;

/** The label of the button of each action, as `namespace:key`. */
export const ACTION_LABELS: Readonly<Record<GuideAction, string>> = {
  select: 'measure:tools.select',
  distance: 'measure:tools.distance',
  bearing: 'measure:tools.bearing',
  area: 'measure:tools.area',
  rings: 'measure:tools.rings',
  text: 'measure:tools.text',
  draw: 'drawing:palette.button',
  freehand: 'drawing:tools.freehand',
  marker: 'drawing:tools.marker',
  sight: 'terrain-tools:tools.sight',
  profile: 'terrain-tools:tools.profile',
  view: 'terrain-tools:tools.view',
  relief: 'map-canvas:controls.relief',
  'open-pack': 'open-pack:switcher.openLabel',
  'new-pack': 'open-pack:newPack',
  'better-heights': 'add-heights:list.add',
  projects: 'manage-projects:menu.projects',
};

/** Where the application says each key: a key that is added does not compile without its words here. */
const KEY_WORDS: Readonly<Record<Shortcut | WindowShortcut, string>> = {
  select: 'letterV',
  distance: 'letterD',
  bearing: 'letterN',
  area: 'letterA',
  rings: 'letterC',
  text: 'letterT',
  draw: 'letterX',
  freehand: 'letterQ',
  marker: 'letterM',
  sight: 'letterL',
  profile: 'letterP',
  view: 'letterS',
  finish: 'enter',
  undoPoint: 'backspace',
  undo: 'ctrlZ',
  redo: 'ctrlY',
  saveFile: 'ctrlS',
  projects: 'ctrlO',
  duplicate: 'ctrlD',
  cancel: 'escape',
  addLeg: 'letterE',
  addPoint: 'letterI',
  curved: 'letterU',
  roads: 'letterH',
  bend: 'letterK',
  remove: 'delete',
  wholeMap: 'letterF',
  relief: 'letterZ',
  help: 'question',
  diagnostics: 'ctrlAltD',
  overlay: 'ctrlAltP',
};

/** The shortcuts that a chapter can name. */
export const KEY_IDS = Object.keys(KEY_WORDS);

/** What a mark shows. */
export interface MarkWords {
  readonly look: 'label' | 'key';
  readonly text: string;
  /** The tool whose glyph stands before the label. */
  readonly action?: GuideAction;
}

const isAction = (value: string): value is GuideAction => Object.hasOwn(ACTION_LABELS, value);

function labelOf(messages: Messages, path: string): string | undefined {
  const [namespace = '', key = ''] = path.split(':');
  // What the application fills in is left out: "Tilt {degrees}°" reads "Tilt".
  return messages(namespace, key)?.replace(/:?\s*[“"]?\{[^{}]*\}[”"]?°?/g, '');
}

/** The words of the mark `{{name:value}}`; undefined when it names nothing that the application has. */
export function wordsOfMark(
  messages: Messages,
  name: string,
  value: string,
): MarkWords | undefined {
  if (name === 'tool') {
    if (!isAction(value)) return undefined;
    const text = labelOf(messages, ACTION_LABELS[value]);
    return text === undefined ? undefined : { look: 'label', text, action: value };
  }
  if (name === 'key') {
    if (!Object.hasOwn(KEY_WORDS, value)) return undefined;
    // SAFETY: the line above holds `value` to the names of the table.
    const text = messages('map-canvas', `press.${KEY_WORDS[value as keyof typeof KEY_WORDS]}`);
    return text === undefined ? undefined : { look: 'key', text };
  }
  // The name of any other key, or of what the mouse does.
  if (name === 'press') {
    const text = messages('map-canvas', `press.${value}`);
    return text === undefined ? undefined : { look: 'key', text };
  }
  const text = labelOf(messages, `${name}:${value}`);
  return text === undefined ? undefined : { look: 'label', text };
}
