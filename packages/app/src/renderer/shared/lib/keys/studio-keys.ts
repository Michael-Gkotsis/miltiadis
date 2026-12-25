/**
 * The keys of the studio (`docs/design/keys.md`, "In the studio").
 *
 * @remarks
 * Owns: which key does what while the studio is open, where the letters have uses of their own.
 * Does not own: how a key is read and written (`shortcuts.ts`), undo and saving the project, which keep their
 * keys everywhere, or what each does (`features/studio/ui/use-studio-keys.ts`). They stand here because the guide names them too.
 * Runs in: Electron renderer.
 */
import { textOfPress, type Press } from './shortcuts.ts';

export const STUDIO_KEYS = {
  play: [{ key: ' ' }],
  back: [{ code: 'KeyJ' }],
  halt: [{ code: 'KeyK' }],
  on: [{ code: 'KeyL' }],
  slower: [{ key: ',' }],
  faster: [{ key: '.' }],
  frameBack: [{ key: 'ArrowLeft' }],
  frameOn: [{ key: 'ArrowRight' }],
  secondBack: [{ key: 'ArrowLeft', shift: true }],
  secondOn: [{ key: 'ArrowRight', shift: true }],
  edgeBack: [{ code: 'BracketLeft' }],
  edgeOn: [{ code: 'BracketRight' }],
  start: [{ key: 'Home' }],
  end: [{ key: 'End' }],
  repeat: [{ code: 'KeyR' }],
  thingBefore: [{ key: 'ArrowUp' }],
  thingAfter: [{ key: 'ArrowDown' }],
  beginHere: [{ code: 'KeyQ' }],
  endHere: [{ code: 'KeyW' }],
  earlierFrame: [{ key: 'ArrowLeft', alt: true }],
  laterFrame: [{ key: 'ArrowRight', alt: true }],
  earlierSecond: [{ key: 'PageUp', alt: true }],
  laterSecond: [{ key: 'PageDown', alt: true }],
  appears: [{ code: 'KeyA' }],
  changes: [{ code: 'KeyS' }],
  leaves: [{ code: 'KeyD' }],
  changeHere: [{ code: 'KeyC' }],
  follow: [{ code: 'KeyG' }],
  remove: [{ key: 'Delete' }],
  removeClosing: [{ key: 'Delete', shift: true }],
  duplicate: [{ code: 'KeyD', ctrl: true }],
  copyWay: [{ code: 'KeyC', ctrl: true, shift: true }],
  useWay: [{ code: 'KeyV', ctrl: true, shift: true }],
  takeView: [{ code: 'KeyV' }],
  words: [{ code: 'KeyT' }],
  thing: [{ code: 'KeyN' }],
  film: [{ code: 'KeyE', ctrl: true }],
  picture: [{ code: 'KeyE', ctrl: true, shift: true }],
  whole: [{ code: 'KeyF' }],
  closer: [{ key: '+', anyShift: true }],
  farther: [{ key: '-' }],
  mapWest: [{ key: 'ArrowLeft', ctrl: true }],
  mapEast: [{ key: 'ArrowRight', ctrl: true }],
  mapNorth: [{ key: 'ArrowUp', ctrl: true }],
  mapSouth: [{ key: 'ArrowDown', ctrl: true }],
  letGo: [{ key: 'Escape' }],
  help: [{ key: '?', anyShift: true }, { key: 'F1' }],
} as const satisfies Readonly<Record<string, readonly Press[]>>;

export type StudioKey = keyof typeof STUDIO_KEYS;

/** The first key of `name`, for the tooltip of the button that does the same. */
export const studioKeyText = (name: StudioKey): string => textOfPress(STUDIO_KEYS[name][0]);
