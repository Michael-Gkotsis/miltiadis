/**
 * The packs of the library as one map around the open pack (M16 plan).
 *
 * @remarks
 * Owns: the public API of the `region-packs` slice: `regionOf`, which opens and closes what is drawn beside the
 * open pack; `RegionList` for the panel; `RegionOnMap`, the outlines and the card of a pack; `WorkIn`, the way to
 * the pack that holds a place.
 * Does not own: opening the pack that is worked in (`features/open-pack`) or drawing (`shared/map-adapter`).
 * Runs in: Electron renderer, in chunks that `app/` loads with the map and the parts round it.
 */
export {
  regionOf,
  type Region,
  type RegionDeps,
  type RegionJoin,
  type RegionState,
} from './model/region.ts';
export { byWorth } from './model/near-packs.ts';
export { OUTLINES } from './lib/outlines.ts';
export { RegionList, type RegionListProps } from './ui/region-list.tsx';
export { WorkIn, type WorkInProps } from './ui/work-in.tsx';
export { RegionOnMap, type RegionOnMapProps } from './ui/region-on-map.tsx';
