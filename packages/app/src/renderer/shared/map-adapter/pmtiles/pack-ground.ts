/**
 * Which pack gives which ground, where several lie on one map (M16 plan T03, T04).
 *
 * @remarks
 * Owns: the ground that is left to each pack by those before it, and the parts that one tile is put together
 * from.
 * Does not own: cutting ground (`@miltiadis/domain/tiles`), the order of the packs (the caller), reading their
 * tiles (`protocol.ts`) or putting them together (`workers/tile-join.worker.ts`).
 * Runs in: Electron renderer. Pure.
 *
 * INVARIANT: a place belongs to the first pack whose frame holds it, for every layer: a later pack shows
 * nothing there, not even a layer that the first one does not have. So nothing is drawn twice, and heights,
 * roads and photo of one place come from one pack.
 *
 * UNITS: the square of the world, 0 to 1 eastward and southward, or that of one tile.
 */
import type { PackLayer } from '@miltiadis/domain';
import { boxShape, cut, TILE_MARGIN, type Convex, type SquarePoint } from '@miltiadis/domain/tiles';

/** A tile with what is drawn over its edges. */
const WIDE_TILE = boxShape({
  ...{ west: -TILE_MARGIN, north: -TILE_MARGIN },
  ...{ east: 1 + TILE_MARGIN, south: 1 + TILE_MARGIN },
});
const TILE = boxShape({ west: 0, north: 0, east: 1, south: 1 });

/** A pack as its tiles are read. */
export interface GroundPack {
  readonly mountId: string;
  /** The frame in the square of the world. */
  readonly frame: readonly Convex[];
  readonly layers: readonly PackLayer[];
}

/**
 * What a source of the map draws: a layer of the packs, or `raised`, the heights to which the map in 3D raises
 * the ground. Those are with trees and buildings where a pack has them (its layer `surface`), for a photo over
 * the bare ground lets roofs run down the slope, and the bare ground of the next pack beside it.
 */
export type TileLayer = Exclude<PackLayer['key'], 'surface'> | 'raised';

/** The layer of a pack that gives the tiles of `key`. */
export const layerOf = (layers: readonly PackLayer[], key: TileLayer): PackLayer | undefined => {
  const named = (name: PackLayer['key']) => layers.find((each) => each.key === name);
  return key === 'raised' ? (named('surface') ?? named('elevation')) : named(key);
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
  const n = 2 ** z;
  const parts: TilePart<P>[] = [];
  let left: readonly Convex[] = [WIDE_TILE];
  let isFirst = true;
  for (const pack of packs) {
    const frame = pack.frame.map((piece) =>
      piece.map(([px, py]): SquarePoint => [px * n - x, py * n - y]),
    );
    const { inside, outside } = cut(left, frame);
    if (inside.length === 0) continue;
    const isWhole = isFirst && cut([TILE], frame).outside.length === 0;
    isFirst = false;
    left = isWhole ? [] : outside;
    const layer = layerOf(pack.layers, key);
    if (layer !== undefined && layer.minZoom <= z) {
      const depth = Math.max(0, z - layer.maxZoom);
      const at = [z - depth, Math.floor(x / 2 ** depth), Math.floor(y / 2 ** depth)] as const;
      parts.push({ pack, layer, at, depth, areas: isWhole ? null : inside });
    }
    if (left.length === 0) break;
  }
  return parts;
}
