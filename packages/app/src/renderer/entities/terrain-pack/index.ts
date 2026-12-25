/**
 * The terrain pack as the window knows it: the pack that is open and the card of a catalogue row
 * (M1 plan 2.3, 8).
 *
 * @remarks
 * Owns: the public API of the `terrain-pack` slice: `createPackStore` and its states, `PackCard`,
 * the word for the state of a row, the name of a vertical datum, and what is said of estimated heights.
 * Does not own: opening and closing packs or the dialog (`features/open-pack`), the channels
 * (`shared/api`) or drawing a pack on the map.
 * Runs in: Electron renderer.
 */
export { datumName } from './lib/datum-name.ts';
export { estimateNotices, hasEstimates } from './lib/estimates.ts';
export { isOnPack } from './lib/is-on-pack.ts';
export { sizeInUnits } from './lib/pack-figures.ts';
export { createPackStore } from './model/pack-store.ts';
export type { OpenPack, PackEvent, PackState, PackStore } from './model/pack-store.ts';
export { PackCard, usePackState } from './ui/pack-card.tsx';
export type { PackCardProps, PackRelation } from './ui/pack-card.tsx';
