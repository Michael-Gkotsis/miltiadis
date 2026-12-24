/**
 * Where a tile comes from: one link of the chain that the tile cache asks in turn (M2 plan 2.4, 7.4).
 *
 * @remarks
 * Owns: `TileSource`, the port.
 * Does not own: the links: a grid file (`../cache/grid-file-source.ts`), a tile made from coarser ones
 * (`../cache/virtual-tile.ts`), slopes (`../cache/slope-tile.ts`); the order (`../cache/tile-cache.ts`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * Pattern: Chain of responsibility: a patch lies over the pack and a missing level is made, without a
 * branch in any kernel.
 */
import type { Result } from '@miltiadis/domain';
import type { TileAddress } from '../cache/page-table.ts';
import type { TerrainError } from './byte-source.ts';

/** What became of a tile: its cells are in the slot, all of them have one value, or the source has none. */
export type TileLoad = 'loaded' | 'absent' | { readonly constant: number };

/** One link of the chain. */
export interface TileSource {
  /**
   * Fills the slot at byte offset `slot` with the tile and writes the columns of a stored one, or says what
   * else became of it. Runs on the worker that has claimed the page.
   */
  load(tile: TileAddress, slot: number): Promise<Result<TileLoad, TerrainError>>;
}
