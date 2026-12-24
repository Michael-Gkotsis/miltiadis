/**
 * The pinned tiles that a kernel call reads, through the page table (M2 plan 3.5): the TypeScript twin of
 * `PinnedTiles` in `crates/kernels-wasm/src/mem.rs`.
 *
 * @remarks
 * Owns: `NO_PAGE`, `pinnedTiles`, `isStoredPages`, and `pinnedRegions`, the same tiles as ranges for a capture.
 * Does not own: pinning (`cache/pins.ts`); reading cells one by one (`tile-cursor.ts`).
 * Runs in: every runtime that runs kernels. No DOM, no Node imports.
 *
 * THREAD: the caller holds a pin on each tile, so neither its word nor its columns nor its cells change
 * during the call. A page that is not pinned gives no tile.
 */
import { GRID_TILE_CELLS, max, min } from '@miltiadis/domain';
import { FIXED_BYTES, PARTS, SIZES } from '@miltiadis/domain/layout';
import { i32At, u16At, u32At, u8At } from '../../memory/views.ts';
import type { Region } from '../regions.ts';
import type { WasmMemory } from '../wasm-types.ts';
import { RANK_NOT_STATED } from './los.ts';
import type { Tiles, TileValues } from './tile-cursor.ts';

/** The page of a layer that a call does not have. */
export const NO_PAGE = 0xffff_ffff;

const AREA = GRID_TILE_CELLS * GRID_TILE_CELLS;
/** The top three bits of a page word, and its payload (`cache/page-table.ts`). */
const CONSTANT = 0b010;
const RESIDENT = 0b100;

/** Whether `count` pages from `page` on have the columns of stored tiles. */
export const isStoredPages = (page: number, count: number): boolean =>
  page + count <= SIZES.storedPlanes * SIZES.tilesPerPlane;

/** The first pages of the layers of a call; a layer above the ground may be `NO_PAGE`. */
export interface LayerPages {
  readonly ground: number;
  readonly surface: number;
  readonly canopy: number;
}

/** The tiles of `memory` from these pages on. A tile that lies where the call writes, in `outs`, is refused. */
export function pinnedTiles(memory: WasmMemory, pages: LayerPages, outs: readonly Region[]): Tiles {
  const words = u32At(memory, PARTS.pageTable.offset, PARTS.pageTable.count);
  const bases = i32At(memory, PARTS.pageBase.offset, PARTS.pageBase.count);
  const shifts = u8At(memory, PARTS.pageShift.offset, PARTS.pageShift.count);
  const ranks = u8At(memory, PARTS.pageSourceRank.offset, PARTS.pageSourceRank.count);
  const valuesOf = (page: number, cellBytes: 1 | 2): TileValues | null => {
    const word = words[page] ?? 0;
    const payload = word & 0x1fff_ffff;
    const rank = min(ranks[page] ?? 0, RANK_NOT_STATED);
    if (word >>> 29 === CONSTANT) {
      return { cells: null, value: payload & (cellBytes === 2 ? 0xffff : 0xff), rank };
    }
    if (word >>> 29 !== RESIDENT) return null;
    const bytes = AREA * cellBytes;
    const offset = FIXED_BYTES + (payload * SIZES.poolBlockBytes) / 2;
    const isWritten = outs.some(
      (out) => out.bytes > 0 && offset < out.offset + out.bytes && out.offset < offset + bytes,
    );
    if (isWritten || offset + bytes > memory.buffer.byteLength) return null;
    const cells = cellBytes === 2 ? u16At(memory, offset, AREA) : u8At(memory, offset, AREA);
    return { cells, value: 0, rank };
  };
  const layer = (first: number): Tiles['surface'] =>
    first === NO_PAGE ? null : (index) => valuesOf(first + index, 1);
  return {
    ground(index) {
      const page = pages.ground + index;
      const values = valuesOf(page, 2);
      if (values === null) return null;
      return { ...values, base: bases[page] ?? 0, shift: shifts[page] ?? 0 };
    },
    surface: layer(pages.surface),
    canopy: layer(pages.canopy),
  };
}

/** Tables with a column for each page that the kernels read, and the bytes of an entry. */
const COLUMNS = [
  [PARTS.pageTable.offset, 4],
  [PARTS.pageBase.offset, 4],
  [PARTS.pageShift.offset, 1],
  [PARTS.pageSourceRank.offset, 1],
] as const;

/**
 * What a call reads of the tables and the pool, when its cells lie in the box around `cells` on a frame of
 * `cols` cells; the first of `pages` is the ground.
 */
export function pinnedRegions(
  memory: WasmMemory,
  pages: readonly number[],
  cols: number,
  cells: { readonly cols: readonly number[]; readonly rows: readonly number[] },
): Region[] {
  const tileOf = (cell: number): number => (cell - (cell % GRID_TILE_CELLS)) / GRID_TILE_CELLS;
  // A batch has too many cells to be arguments of one call.
  const span = (values: readonly number[]): readonly [least: number, most: number] => [
    tileOf(values.reduce((least, value) => min(least, value))),
    tileOf(values.reduce((most, value) => max(most, value))),
  ];
  const [[west, east], [south, north]] = [span(cells.cols), span(cells.rows)];
  const tileCols = tileOf(cols - 1) + 1;
  const words = u32At(memory, PARTS.pageTable.offset, PARTS.pageTable.count);
  return pages.flatMap((first, layer) => {
    if (first === NO_PAGE) return [];
    const from = first + south * tileCols + west;
    const count = (north - south) * tileCols + east - west + 1;
    const regions: Region[] = COLUMNS.map(([offset, bytes]) => ({
      offset: offset + from * bytes,
      bytes: count * bytes,
    }));
    for (let row = south; row <= north; row += 1) {
      for (let col = west; col <= east; col += 1) {
        const word = words[first + row * tileCols + col] ?? 0;
        if (word >>> 29 !== RESIDENT) continue;
        const offset = FIXED_BYTES + ((word & 0x1fff_ffff) * SIZES.poolBlockBytes) / 2;
        regions.push({ offset, bytes: AREA * (layer === 0 ? 2 : 1) });
      }
    }
    return regions;
  });
}
