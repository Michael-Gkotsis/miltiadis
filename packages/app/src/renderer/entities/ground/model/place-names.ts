/**
 * The named places of the pack on the map (M2 plan, T38, T61).
 *
 * @remarks
 * Owns: reading them out of the vector tiles, a tile at a time or those of the whole pack.
 * Does not own: which features are places (`../lib/ground-kinds.ts`) or finding one by its name
 * (`../lib/place-search.ts`).
 * Runs in: Electron renderer.
 */
import type { Geodetic } from '@miltiadis/domain';
import { featuresOfTile, placeOfTileUnits, TILE_UNITS, tileUnitsOf } from '@/shared/lib/index.ts';
import type { BasemapTiles } from '@/shared/map-adapter/index.ts';
import { namedPlacesOf, type NamedPlace } from '../lib/ground-kinds.ts';

/** Every place with a name stands in the tiles from this zoom on; one of them is about 7 km wide. */
export const PLACE_ZOOM = 12;

export async function placesOfTile(
  tiles: BasemapTiles,
  col: number,
  row: number,
  zoom: number,
): Promise<readonly NamedPlace[]> {
  const bytes = new Uint8Array(await tiles.read(col, row, zoom));
  const named = featuresOfTile(bytes, ['place']).get('place') ?? [];
  const [left, top] = [col * TILE_UNITS, row * TILE_UNITS];
  return namedPlacesOf(named, ([x, y]) => placeOfTileUnits([left + x, top + y], zoom));
}

/** The corners of the pack's area. */
export interface Extent {
  readonly southWest: Geodetic;
  readonly northEast: Geodetic;
}

/** Tiles that are read at once, so that those of the map are not kept waiting. */
const AT_ONCE = 8;

/**
 * Every named place of a pack, some two hundred tiles of a pack of 100 km. A tile that cannot be read is
 * left out: the adapter tells of files that stopped answering.
 */
export async function allPlacesOf(
  tiles: BasemapTiles,
  { southWest, northEast }: Extent,
  isStopped: () => boolean,
): Promise<readonly NamedPlace[]> {
  const zoom = Math.min(PLACE_ZOOM, tiles.zoom);
  const [west, south] = tileUnitsOf(southWest, zoom).map((at) => Math.floor(at / TILE_UNITS));
  const [east, north] = tileUnitsOf(northEast, zoom).map((at) => Math.floor(at / TILE_UNITS));
  const wanted: (readonly [number, number])[] = [];
  for (let row = north ?? 0; row <= (south ?? -1); row += 1) {
    for (let col = west ?? 0; col <= (east ?? -1); col += 1) wanted.push([col, row]);
  }
  const found: NamedPlace[] = [];
  const readOn = async (): Promise<void> => {
    for (let next = wanted.pop(); next !== undefined; next = wanted.pop()) {
      if (isStopped()) return;
      found.push(...(await placesOfTile(tiles, ...next, zoom).catch(() => [])));
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, readOn));
  return found;
}
