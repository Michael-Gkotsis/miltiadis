/**
 * The moment of a video that the map of the window shows, while the studio is open.
 *
 * @remarks
 * Owns: the one place where the studio says it, and where what paints the map reads it.
 * Does not own: what a moment holds (`../lib/moment.ts`), or painting it (each tool paints its own things).
 * Runs in: Electron renderer, without the DOM.
 */
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import type { Moment } from '../lib/moment.ts';

/** `null` while the map shows the project as it is. */
export type MomentOnMap = StoreApi<{ readonly moment: Moment | null }>;

const onMaps = new WeakMap<MapAdapter, MomentOnMap>();

/** The one of `map`: the studio and what paints the map come to it at different times. */
export function momentOnMapOf(map: MapAdapter): MomentOnMap {
  let found = onMaps.get(map);
  if (found === undefined) {
    found = createStore<{ readonly moment: Moment | null }>()(() => ({ moment: null }));
    onMaps.set(map, found);
  }
  return found;
}
