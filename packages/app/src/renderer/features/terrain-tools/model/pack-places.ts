/**
 * Every named place of the open pack, read once, for finding one by its name (M2 plan, T61).
 *
 * @remarks
 * Owns: starting the reading when a name is first looked for, and keeping what was found with the pack.
 * Does not own: the reading (`place-names.ts`) or the search (`../lib/place-search.ts`).
 * Runs in: Electron renderer.
 */
import type { PackManifest } from '@miltiadis/domain';
import type { BasemapTiles, MapAdapter } from '@/shared/map-adapter/index.ts';
import { searchedOf, type SearchedPlace } from '../lib/place-search.ts';
import { allPlacesOf } from './place-names.ts';

/** By the tiles of a pack, which are another object for each opening. */
const known = new WeakMap<BasemapTiles, Promise<readonly SearchedPlace[]>>();

export function placesOfPack(
  map: Pick<MapAdapter, 'basemapTiles'>,
  { extentE7 }: Pick<PackManifest, 'extentE7'>,
): Promise<readonly SearchedPlace[]> {
  const tiles = map.basemapTiles();
  if (tiles === null) return Promise.resolve([]);
  let places = known.get(tiles);
  if (places === undefined) {
    const { minLonE7, minLatE7, maxLonE7, maxLatE7 } = extentE7;
    const extent = {
      southWest: { latDeg: minLatE7 / 1e7, lonDeg: minLonE7 / 1e7 },
      northEast: { latDeg: maxLatE7 / 1e7, lonDeg: maxLonE7 / 1e7 },
    };
    places = allPlacesOf(tiles, extent, () => map.basemapTiles() !== tiles).then(searchedOf);
    known.set(tiles, places);
  }
  return places;
}
