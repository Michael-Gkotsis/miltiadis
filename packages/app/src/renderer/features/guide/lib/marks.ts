/**
 * What the marks in double braces of a chapter stand for: the application's own words and keys.
 *
 * @remarks
 * Owns: finding a label among the application's messages and a key among its shortcuts, so that a chapter
 * cannot name a button or a key otherwise than the application does, in any language.
 * Does not own: the messages (`shared/i18n`) or the shortcuts (`shared/lib/keys/`).
 * Runs in: Electron renderer.
 */
import type { GuideAction } from '@/shared/guide-door/index.ts';
import {
  STUDIO_KEYS,
  studioKeyText,
  textOfPress,
  WINDOW_SHORTCUTS,
  type Presses,
  type Shortcut,
  type StudioKey,
  type WindowShortcut,
} from '@/shared/lib/index.ts';

/** Gives the message `key` of `namespace` in the language in use; undefined when there is none. */
export type Messages = (namespace: string, key: string) => string | undefined;

/** What the application says now: its messages, and the keys in use. */
export interface AppWords {
  readonly messages: Messages;
  readonly presses: Presses;
}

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
  'map-sheet': 'map-sheets:import',
  'open-pack': 'open-pack:switcher.openLabel',
  'new-pack': 'open-pack:newPack',
  'better-heights': 'add-heights:list.add',
  projects: 'manage-projects:menu.projects',
  studio: 'studio:open',
  picture: 'studio:picture.item',
  print: 'print-map:menu.item',
};

const isShortcut = (presses: Presses, name: string): name is Shortcut =>
  Object.hasOwn(presses, name);
const isOfStudio = (name: string): name is StudioKey => Object.hasOwn(STUDIO_KEYS, name);
const isOfWindow = (name: string): name is WindowShortcut => Object.hasOwn(WINDOW_SHORTCUTS, name);

/** The key of the shortcut `name`, which a planner may have changed; undefined when there is no such one. */
function keyText({ messages, presses }: AppWords, name: string): string | undefined {
  if (isOfWindow(name)) {
    return textOfPress({ code: WINDOW_SHORTCUTS[name], ctrl: true, alt: true });
  }
  if (!isShortcut(presses, name)) return undefined;
  const [first] = presses[name];
  return first === undefined ? messages('guide', 'noKey') : textOfPress(first);
}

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
  return messages(namespace, key)?.replace(/:?\s*[“"«]?\{[^{}]*\}[”"»]?°?/g, '');
}

/** The words of the mark `{{name:value}}`; undefined when it names nothing that the application has. */
export function wordsOfMark(words: AppWords, name: string, value: string): MarkWords | undefined {
  const { messages } = words;
  if (name === 'tool') {
    if (!isAction(value)) return undefined;
    const text = labelOf(messages, ACTION_LABELS[value]);
    return text === undefined ? undefined : { look: 'label', text, action: value };
  }
  if (name === 'key') {
    const text = keyText(words, value);
    return text === undefined ? undefined : { look: 'key', text };
  }
  if (name === 'studio-key') {
    return isOfStudio(value) ? { look: 'key', text: studioKeyText(value) } : undefined;
  }
  // The name of any other key, or of what the mouse does.
  if (name === 'press') {
    const text = messages('map-canvas', `press.${value}`);
    return text === undefined ? undefined : { look: 'key', text };
  }
  const text = labelOf(messages, `${name}:${value}`);
  return text === undefined ? undefined : { look: 'label', text };
}
