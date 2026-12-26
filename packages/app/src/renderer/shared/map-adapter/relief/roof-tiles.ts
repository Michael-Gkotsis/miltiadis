/**
 * Which tiles of buildings stand on the raised ground that a map draws now (M17; ADR-0100).
 *
 * @remarks
 * Owns: `groundOf`: the tiles of that ground and how fine their heights are; `roofTilesOn`: the tiles of buildings
 * on them; `standInsFor`: what is drawn for one that is not there yet.
 * Does not own: taking the buildings out of the ground (`../pmtiles/protocol.ts`) or drawing them (`roof-layer.ts`).
 * Runs in: Electron renderer.
 *
 * INVARIANT: a building is in the ground or it is a body, not both and not neither, but for a
 * moment while its tile is first made, and in a damaged pack. So the tiles of buildings follow the ground that is drawn, not the view: MapLibre takes heights up to two zooms coarser than the map,
 * coarser still far away and while finer ones are read. Look at `groundOf` at every update of MapLibre.
 */
import type { Map as MapLibreMap } from 'maplibre-gl';
import { CLEARED_ZOOM } from '../pmtiles/protocol.ts';

export type At = readonly [z: number, x: number, y: number];

/** One tile of the ground that is drawn. */
export interface GroundTile {
  readonly at: At;
  /** The zoom of the heights that it has now; null while it has none. */
  readonly heightsZoom: number | null;
  /** UNITS: m, as they are drawn. */
  readonly low: number;
  readonly high: number;
}

/** The coarsest and the finest tiles of buildings: a cell of a roof is some 4 m and half a metre. */
const COARSEST = 15;
const DEEPEST = 18;
/** As many tiles as there may be before those far away are taken coarser. Never are any left out. */
export const ENOUGH = 40;

/** The tiles of the raised ground of `map`, the nearest first; none while it is flat. */
export function groundOf(map: Pick<MapLibreMap, 'terrain'>): GroundTile[] {
  // SAFETY: MapLibre's type leaves out that a flat map has none.
  const terrain = map.terrain as MapLibreMap['terrain'] | null;
  if (terrain === null) return [];
  return terrain.tileManager.getRenderableTiles().map(({ tileID }) => {
    const source = terrain.tileManager.getSourceTile(tileID, true);
    const { minElevation, maxElevation } = terrain.getMinMaxElevation(tileID);
    const { z, x, y } = tileID.canonical;
    return {
      at: [z, x, y],
      heightsZoom: source?.dem ? source.tileID.canonical.z : null,
      low: minElevation ?? 0,
      high: maxElevation ?? 0,
    };
  });
}

/** The tiles of buildings on `ground`, the nearest first. `isInView` may leave out a part of a tile of the ground. */
export function roofTilesOn(
  ground: readonly GroundTile[],
  isInView: (at: At, on: GroundTile) => boolean,
): At[] {
  const cleared = ground.filter(({ heightsZoom }) => (heightsZoom ?? 0) >= CLEARED_ZOOM);
  let count = cleared.length;
  const wanted = new Map<string, At>();
  for (const on of cleared) {
    const [z, x, y] = on.at;
    const times = 2 ** Math.max(0, z - DEEPEST);
    const own: At = [Math.min(z, DEEPEST), Math.floor(x / times), Math.floor(y / times)];
    const parts = [0, 1].flatMap((down) =>
      [0, 1].map((right): At => [z + 1, 2 * x + right, 2 * y + down]),
    );
    const seen = z < DEEPEST ? parts.filter((part) => isInView(part, on)) : [own];
    // A tile of the ground is twice as wide on the screen as one of the map.
    const isFine = z < COARSEST || count + seen.length - 1 <= ENOUGH;
    if (isFine) count += seen.length - 1;
    for (const at of isFine ? seen : [own]) wanted.set(at.join('/'), at);
  }
  return [...wanted.values()];
}

/** Whether the tile `inner` lies in the coarser one `outer`. */
const isIn = ([z, x, y]: At, [oz, ox, oy]: At): boolean =>
  oz < z && x >> (z - oz) === ox && y >> (z - oz) === oy;

/** The square of a coarser tile that the buildings of one tile fill; the whole one for `[0, 0, 1]`. */
export type Part = readonly [x: number, y: number, side: number];
export const WHOLE: Part = [0, 0, 1];

/**
 * What of `there` shows the buildings of the tile `at` until it is made: its part of the finest that holds it, else
 * those in it. A part only, for its neighbours may be there already.
 */
export function standInsFor<T extends { readonly at: At }>(
  at: At,
  there: readonly T[],
): (readonly [tile: T, part: Part])[] {
  const [z, x, y] = at;
  const holding = there.filter((tile) => isIn(at, tile.at)).sort((a, b) => b.at[0] - a.at[0]);
  const [finest] = holding;
  if (finest === undefined) {
    const inside = there.filter((tile) => isIn(tile.at, at));
    // Of two levels the coarser one, so that no roof is drawn twice.
    const isDouble = (tile: T): boolean => inside.some((other) => isIn(tile.at, other.at));
    return inside.filter((tile) => !isDouble(tile)).map((tile) => [tile, WHOLE]);
  }
  const times = 2 ** (z - finest.at[0]);
  return [[finest, [(x % times) / times, (y % times) / times, 1 / times]]];
}
