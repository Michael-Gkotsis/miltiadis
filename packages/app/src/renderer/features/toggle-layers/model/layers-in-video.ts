/**
 * The layers of the map in a video (M2 plan 1.11, T105).
 *
 * @remarks
 * Owns: which layer groups a step can be of, how much of each is there at a moment, and the map of the window
 * while it shows one.
 * Does not own: what a person chose for the map, which holds for every layer without a step (`layer-store.ts`),
 * or their names (`../lib/names.ts`).
 * Runs in: Electron renderer, without the DOM.
 */
import {
  keyOf,
  momentOnMapOf,
  isSameOnMap,
  shownOf,
  type Moment,
} from '@/entities/moment/index.ts';
import type { GroupShares, MapAdapter } from '@/shared/map-adapter/index.ts';
import { LAYER_SECTIONS } from './layer-store.ts';

/** From the ground up. What is drawn has steps of its own. */
export const VIDEO_LAYERS = [
  ...LAYER_SECTIONS.ground,
  ...LAYER_SECTIONS.ways,
  // The estimated buildings and trees of the map in 3D.
  'blocks',
  'labels',
  // The map sheets of the planner, which lie under the grid.
  'sheets',
  'mgrs-grid',
] as const;

/** How much of each layer with a step is there at `moment`. */
export function layersAt(moment: Moment | null): GroupShares {
  return new Map(
    VIDEO_LAYERS.flatMap((layer) => {
      const thing = { of: 'layer', layer } as const;
      const isIn = moment?.shown.has(keyOf(thing)) === true;
      return isIn ? [[layer, shownOf(moment, thing).opacity] as const] : [];
    }),
  );
}

/** Shows the layers of `map` as the moment says that it shows, for as long as it lives. */
export function followLayersOfVideo(map: MapAdapter): void {
  momentOnMapOf(map).subscribe(({ moment }, before) => {
    if (!isSameOnMap(moment, before.moment)) map.setGroupShares(layersAt(moment));
  });
}
