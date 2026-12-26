/**
 * The tiles of a joined archive and the packs that each is made of (M16 plan T10).
 *
 * @remarks
 * Owns: `tilesOf`: the tiles of one zoom in the order of an archive, with the share of each pack.
 * Does not own: the shares of one tile (`@miltiadis/domain/tiles`) or reading and writing tiles
 * (`join-archives.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 */
import type { PackManifest } from '@miltiadis/domain';
import { tileIdFromZxy } from '@miltiadis/domain/pmtiles';
import { sharesOf, type Ground, type TileShare } from '@miltiadis/domain/tiles';
import { RASTER_MIN_ZOOM, tileRange } from '../raster/mercator.ts';

/** A tile of the joined archive. */
export interface SharedTile {
  readonly id: number;
  readonly at: readonly [z: number, x: number, y: number];
  readonly shares: readonly TileShare[];
}

/**
 * The tiles of zoom `z` in `extent` that some pack has ground in, by ascending id; `grounds` in the order in
 * which the packs count. A coarse tile that lies whole in one pack says so for all below it, so only those at
 * a border are cut.
 */
export function tilesOf(
  grounds: readonly Ground[],
  extent: PackManifest['extentE7'],
  z: number,
): readonly SharedTile[] {
  const range = tileRange(extent, z);
  // As exact as this zoom needs, also for the coarser tiles that are asked on the way.
  const frames = grounds.map((ground) => ground(z));
  const found: SharedTile[] = [];
  const visit = (at: SharedTile['at'], known: readonly TileShare[] | null): void => {
    const [level, x, y] = at;
    const side = 2 ** (z - level);
    const isOutside =
      (x + 1) * side <= range.minX ||
      x * side > range.maxX ||
      (y + 1) * side <= range.minY ||
      y * side > range.maxY;
    if (isOutside) return;
    const shares = known ?? sharesOf(frames, at);
    if (shares.length === 0) return;
    if (level === z) {
      found.push({ id: tileIdFromZxy(z, x, y), at, shares });
      return;
    }
    const isWhole = shares[0]?.areas === null;
    for (const [right, down] of [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ] as const) {
      visit([level + 1, x * 2 + right, y * 2 + down], isWhole ? shares : null);
    }
  };
  const start = tileRange(extent, Math.min(z, RASTER_MIN_ZOOM));
  for (let x = start.minX; x <= start.maxX; x += 1) {
    for (let y = start.minY; y <= start.maxY; y += 1) visit([start.z, x, y], null);
  }
  return found.sort((a, b) => a.id - b.id);
}
