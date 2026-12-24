/**
 * Small pure helpers of the renderer (M0 plan 2.1, 8).
 *
 * @remarks
 * Owns: the public API of the `lib` segment of `shared`: the number formatters (STD-I18N-05), the
 * text of a position in a reference system, the target-size measuring that canary S-11 and the
 * journeys share, where a key is not the map's, and the pointer gestures of a surface (`gesture/`).
 * Does not own: messages (`shared/i18n`). Engines never format.
 * Runs in: Electron renderer.
 */
export { formatCount, formatMeasure } from './format-number.ts';
export { isKeyTaken } from './is-key-taken.ts';
export { measureTargets } from './measure-targets.ts';
export { positionCopyText, positionText } from './position-text.ts';
export type { Gesture, PointerKind } from './gesture/recognizer.ts';
export { useGesture, watchGestures } from './gesture/use-gesture.ts';
