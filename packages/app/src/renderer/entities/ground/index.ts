/**
 * The ground of the open pack: its kind at a place, the shape of the land, and the places with a name
 * (M2 plan, T38 and T61).
 *
 * @remarks
 * Owns: the public API of the `ground` slice: `groundOf`, the words for a kind, the line of the status bar
 * and finding a place by its name.
 * Does not own: heights and slopes (`shared/worker-client`), the map (`shared/map-adapter`) or what is drawn.
 * Runs in: Electron renderer.
 */
export type { GroundKind } from './lib/ground-kinds.ts';
export { groundOf, type GroundTeller } from './model/ground.ts';
export { PLACE_ZOOM } from './lib/place-search.ts';
export { AreaReadout } from './ui/area-readout.tsx';
export { FoundPlaces, usePlaceSearch } from './ui/found-places.tsx';
export { useKindWord } from './ui/use-kind-word.ts';
