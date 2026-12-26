/**
 * Which pack gives which ground, where several lie on one map (M16 plan T03, T04).
 *
 * @remarks
 * Owns: the parts that one tile is put together from.
 * Does not own: which ground is left to each pack by those before it (`@miltiadis/domain/tiles`), the order of
 * the packs (the caller), reading their tiles (`protocol.ts`) or putting them together
 * (`workers/tile-join.worker.ts`).
 * Runs in: Electron renderer. Pure.
 *
 * INVARIANT: a place belongs to the first pack whose frame holds it, for every layer: a later pack shows
 * nothing there, not even a layer that the first one does not have. So nothing is drawn twice, and heights,
 * roads and photo of one place come from one pack. A pack counts only from the first zoom of its base map on:
 * further out an overview shows its ground too, for its heights alone would be relief without sea or roads.
 *
 * UNITS: the square of the world, 0 to 1 eastward and southward, or that of one tile.
 */
import type { PackLayer } from '@miltiadis/domain';
import { sharesOf, type Convex, type Ground } from '@miltiadis/domain/tiles';

/** A pack as its tiles are read. */
export interface GroundPack {
  readonly mountId: string;
  /** The frame in the square of the world. */
  readonly frame: Ground;
  readonly layers: readonly PackLayer[];
  /** Joined from packs whose photos end at different zooms: where a photo tile is missing, a coarser one may be there. */
  readonly hasMixedPhotos: boolean;
  /** Only for the eye: nothing is worked out from its tiles. */
  readonly isOverview: boolean;
}

/**
 * What a source of the map draws: a layer of the packs, or one of two that are made of several:
 *
 * - `raised`: heights with trees and buildings where a survey measured them (the layer `surface` of a pack), and
 *   the bare ground of the next pack beside it.
 * - `relief`: the ground of the map in 3D: `raised` with woods of estimated height on it, and without the buildings
 *   that are drawn as bodies.
 */
export type TileLayer = Exclude<PackLayer['key'], 'surface'> | 'raised' | 'relief';

/** The layer of a pack that gives the tiles of `key`. */
export const layerOf = (layers: readonly PackLayer[], key: TileLayer): PackLayer | undefined => {
  const named = (name: PackLayer['key']) => layers.find((each) => each.key === name);
  return key === 'raised' || key === 'relief'
    ? (named('surface') ?? named('elevation'))
    : named(key);
};

/** What one pack gives to a tile. */
export interface TilePart<P extends GroundPack = GroundPack> {
  readonly pack: P;
  readonly layer: PackLayer;
  /** The tile of its archive: the one that was asked for, or a coarser one that covers it. */
  readonly at: readonly [z: number, x: number, y: number];
  /** How many zooms coarser that is. */
  readonly depth: number;
  /** Its ground in the square of the tile that was asked for; `null` for all of it. */
  readonly areas: readonly Convex[] | null;
}

/** What the tile z/x/y of the layer `key` is put together from; `packs` in the order in which they count. */
export function partsOf<P extends GroundPack>(
  packs: readonly P[],
  key: TileLayer,
  [z, x, y]: TilePart['at'],
): readonly TilePart<P>[] {
  const drawn = packs.filter(({ layers }) => (layerOf(layers, 'basemap')?.minZoom ?? 0) <= z);
  const frames = drawn.map(({ frame }) => frame(z));
  return sharesOf(frames, [z, x, y]).flatMap(({ index, areas }): TilePart<P>[] => {
    const pack = drawn[index];
    const layer = pack && layerOf(pack.layers, key);
    if (pack === undefined || layer === undefined || layer.minZoom > z) return [];
    const depth = Math.max(0, z - layer.maxZoom);
    const at = [z - depth, Math.floor(x / 2 ** depth), Math.floor(y / 2 ** depth)] as const;
    return [{ pack, layer, at, depth, areas }];
  });
}
