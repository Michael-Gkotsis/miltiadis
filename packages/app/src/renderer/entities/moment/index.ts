/**
 * What of the map is there at one moment of a video (M2 plan 1.11, T105; ADR-0080).
 *
 * @remarks
 * Owns: the public API of the `moment` slice. The studio makes a moment, and each tool that has things on the
 * map paints them as the moment says, so that none of them knows the studio.
 * Does not own: videos and their steps (`features/studio`).
 * Runs in: Electron renderer, without the DOM.
 */
export { lettersOf } from './lib/letters.ts';
export { isIn, isSameOnMap, keyOf, momentOf, shownOf, viewBetween, WHOLE } from './lib/moment.ts';
export type { DrawingPart, Moment, PlaceOn, Shown } from './lib/moment.ts';
export { momentOnMapOf, type MomentOnMap } from './model/moment-on-map.ts';
