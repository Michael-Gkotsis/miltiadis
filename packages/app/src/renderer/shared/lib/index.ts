/**
 * Small pure helpers of the renderer (M0 plan 2.1, 8).
 *
 * @remarks
 * Owns: the public API of the `lib` segment of `shared`: the number formatters (STD-I18N-05), the fold of text
 * for search, asking only for the newest (`newestOnly`), the text of a position in a reference system, places
 * on the grid of a pack, the target-size measuring that canary S-11 and the journeys share, the keyboard
 * shortcuts with the keys in use, writing SVG (`svg/`), and the pointer gestures of a surface (`gesture/`).
 * Does not own: messages (`shared/i18n`). Engines never format.
 * Runs in: Electron renderer.
 */
export { bearingOf, decimalYearOf, directionOf, type Bearing, type North } from './bearing.ts';
export { gridPointOf, placeOf, type GridPlace } from './grid-place.ts';
export { foldText, textFit } from '../../../common/text-fold.ts';
export { dataAddressOf } from './svg/data-address.ts';
export { formatCount, formatMeasure, isLong } from './number/format-number.ts';
export { roundedRise } from './number/rise.ts';
export { measureTargets } from './measure-targets.ts';
export { newestOnly } from './newest-only.ts';
export { denominatorOf, scaleLengthOf } from './number/scale.ts';
export { degreesText, positionCopyText, positionText, systemName } from './position-text.ts';
export { svg, type SvgNode } from './svg/svg.ts';
export {
  offerCommands,
  offeredCommands,
  runCommand,
  said,
  say,
  useCommands,
  type Commands,
} from './keys/commands.ts';
export { setKeymap, shortcutOf, useKeymap, useKeyOf, type Keymap } from './keys/keymap.ts';
export {
  closesOrReloads,
  defaultKeyOf,
  holderOf,
  isChangeable,
  isPlain,
  isPlainKey,
  isToolShortcut,
  ownKeyOf,
  pressesOf,
  shortcutIn,
  textOfOwnKey,
  textOfPress,
  withKey,
  type OwnKeys,
  type Press,
  type Presses,
  type Shortcut,
} from './keys/shortcuts.ts';
export { cardOnShow, PANEL_BUTTON, showCard, toggleCard, type CardId } from './open-card.ts';
export { useCommandOf, type CommandProps } from './keys/use-command.ts';
export { useRelief } from './use-relief.ts';
export { STUDIO_KEYS, studioKeyText, type StudioKey } from './keys/studio-keys.ts';
export { WINDOW_SHORTCUTS, type WindowShortcut } from './keys/window-shortcuts.ts';
export type { Gesture, PointerKind } from './gesture/recognizer.ts';
export {
  FEATURE_TYPE,
  featuresOfTile,
  TILE_UNITS,
  placeOfTileUnits,
  tileUnitsOf,
  type TileFeature,
  type TilePoint,
} from './vector-tile.ts';
export { useGesture, watchGestures } from './gesture/use-gesture.ts';
