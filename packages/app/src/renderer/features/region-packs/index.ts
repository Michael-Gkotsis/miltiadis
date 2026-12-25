/**
 * The packs of the library as one map around the open pack (M16 plan).
 *
 * @remarks
 * Owns: the public API of the `region-packs` slice: `followRegion`, which opens and closes what is drawn
 * beside the open pack.
 * Does not own: opening the pack that is worked in (`features/open-pack`) or drawing (`shared/map-adapter`).
 * Runs in: Electron renderer, in a chunk of its own that `app/` loads with the map.
 */
export { followRegion, type Region, type RegionDeps, type RegionState } from './model/region.ts';
