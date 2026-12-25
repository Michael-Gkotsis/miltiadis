/**
 * Heights that lie over each other: the patches of a pack, the last one added first, then the pack's own
 * (M2 plan 2.4, 4.16).
 *
 * @remarks
 * Owns: `LayeredHeights`, which fills the cells that a patch has no height for from what lies under it.
 * Does not own: the links themselves (`grid-file-source.ts`, `virtual-tile.ts`); which patches there are
 * (`../service/pack.ts`).
 * Runs in: terrain workers, Node. No DOM, no Node imports.
 *
 * A patch stores its own cells and nothing of the pack, so patches can lie side by side in one tile and
 * any of them can be removed. The tiles at its edge are put together here, when they are read.
 */
import { GRID_TILE_CELLS, max, ok, type Result } from '@miltiadis/domain';
import { LAYER_KINDS, TILE_FLAG } from '../gridstore/format.ts';
import { heightTile, NO_HEIGHT_CM } from '../gridstore/quantise.ts';
import { cellFacts } from '../gridstore/writer.ts';
import { u16At } from '../memory/views.ts';
import type { TerrainError } from '../ports/byte-source.ts';
import type { TileLoad, TileSource } from '../ports/tile-source.ts';
import { setColumns, type SharedTables, type TileAddress } from './page-table.ts';

const CELLS = GRID_TILE_CELLS * GRID_TILE_CELLS;
const ELEVATION = 0;
const NO_DATA = LAYER_KINDS[ELEVATION]?.noData ?? 0xffff;

/** The links of a chain, of which each fills the holes of those before it. */
export class LayeredHeights implements TileSource {
  readonly #links: readonly TileSource[];
  readonly #tables: SharedTables;

  /** `links`, the uppermost first; each writes the columns of a tile that it loads. */
  constructor(links: readonly TileSource[], tables: SharedTables) {
    this.#links = links;
    this.#tables = tables;
  }

  /** Loads a tile of heights; one of another layer comes from the first link that has it. */
  async load(tile: TileAddress, slot: number): Promise<Result<TileLoad, TerrainError>> {
    const { flags, sourceRank, crc } = this.#tables;
    const { page } = tile;
    let heights: Int32Array | undefined;
    let rank = 0;
    let check = 0;
    for (const link of this.#links) {
      const result = await link.load(tile, slot);
      if (!result.ok) return result;
      if (result.value === 'absent') continue;
      const isWhole = ((flags[page] ?? 0) & TILE_FLAG.hasNoData) === 0;
      if (tile.kind !== ELEVATION || (heights === undefined && isWhole)) return result;
      heights ??= new Int32Array(CELLS).fill(NO_HEIGHT_CM);
      if (this.#fill(heights, tile, slot, result.value)) {
        // The worst source of a tile speaks for all of it.
        rank = max(rank, sourceRank[page] ?? 15);
        check = (((check << 5) | (check >>> 27)) ^ (crc[page] ?? 0)) >>> 0;
      }
      if (isWhole) break;
    }
    return heights === undefined ? ok('absent') : ok(this.#store(heights, tile, slot, rank, check));
  }

  /** Puts the heights of the loaded tile where there are none yet; whether there was such a place. */
  #fill(heights: Int32Array, { page }: TileAddress, slot: number, load: TileLoad): boolean {
    const base = this.#tables.base[page] ?? 0;
    const shift = this.#tables.shift[page] ?? 0;
    const cells = typeof load === 'object' ? undefined : u16At(this.#tables.memory, slot, CELLS);
    const one = typeof load === 'object' ? load.constant : NO_DATA;
    let hasFilled = false;
    for (let at = 0; at < CELLS; at += 1) {
      if (heights[at] !== NO_HEIGHT_CM) continue;
      const q = cells?.[at] ?? one;
      if (q === NO_DATA) continue;
      heights[at] = base + (q << shift);
      hasFilled = true;
    }
    return hasFilled;
  }

  /** Writes the finished tile into the slot, with its columns. */
  #store(
    heights: Int32Array,
    { page }: TileAddress,
    slot: number,
    sourceRank: number,
    crc: number,
  ): TileLoad {
    const { cells, base, shift } = heightTile(heights);
    const { minQ, maxQ, hasNoData } = cellFacts(cells, NO_DATA);
    u16At(this.#tables.memory, slot, CELLS).set(cells);
    const flags = TILE_FLAG.mixedSources | (hasNoData ? TILE_FLAG.hasNoData : 0);
    setColumns(this.#tables, page, { base, shift, minQ, maxQ, sourceRank, crc, flags, codec: 0 });
    return minQ === maxQ && (!hasNoData || minQ === NO_DATA) ? { constant: minQ } : 'loaded';
  }
}
