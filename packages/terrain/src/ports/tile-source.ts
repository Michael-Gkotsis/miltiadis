/**
 * Where a tile comes from: one link of the chain that the tile cache asks in turn (M2 plan 2.4, 7.4).
 *
 * @remarks
 * Owns: `TileSource`, the port.
 * Does not own: the links: a grid file (`../cache/grid-file-source.ts`), a tile made from coarser ones
 * (`../cache/virtual-tile.ts`); the order (`../cache/tile-cache.ts`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * Pattern: Chain of responsibility: a patch lies over the pack and a missing level is made, without a
 * branch in any kernel.
 */
import type { Result } from '@miltiadis/domain';
import type { TileAddress } from '../cache/page-table.ts';
import type { TerrainError } from './byte-source.ts';

/** One link of the chain. */
export interface TileSource {
  /**
   * Fills the slot at byte offset `slot` with the tile and writes its columns, or says that every cell
   * has the value in the column `minQ`, or that this source does not have the tile. Runs on the worker
   * that has claimed the page.
   */
  load(
    tile: TileAddress,
    slot: number,
  ): Promise<Result<'loaded' | 'constant' | 'absent', TerrainError>>;
}
