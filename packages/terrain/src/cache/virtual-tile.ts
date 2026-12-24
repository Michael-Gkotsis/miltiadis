/**
 * Tiles of a level finer than the data, made from the finest one that exists (M2 plan 2.4, 4.12).
 *
 * @remarks
 * Owns: `VirtualTileSource`, the last link of the chain: which coarse tiles lie under a fine one.
 * Does not own: the heights between them (`tk_tile_upsample`); loading them (`tile-cache.ts`).
 * Runs in: terrain workers, Node. No DOM, no Node imports.
 *
 * ASSUMPTION(TER-LEVEL-V1): a height between the centres of coarse cells lies on the bilinear surface
 * through them; codes and heights above ground are those of the coarse cell. A virtual tile adds no
 * detail, it only gives every kernel cells of one size.
 */
import { cellsAtLevel, floor, GRID_TILE_CELLS, max, min, ok, type Result } from '@miltiadis/domain';
import { LAYER_KINDS, PLANE, TILE_FLAG } from '../gridstore/format.ts';
import type { UpsamplePlace } from '../kernels/ts/upsample.ts';
import { u16At, u8At } from '../memory/views.ts';
import type { TerrainError } from '../ports/byte-source.ts';
import type { TileSource } from '../ports/tile-source.ts';
import {
  cellBytesOf,
  halfOffset,
  setColumns,
  type PageMap,
  type SharedTables,
  type TileAddress,
} from './page-table.ts';
import { halfOf } from './tile-pool.ts';
import type { SharedSource, TileKernels } from './tile-kernels.ts';

const COLS = GRID_TILE_CELLS;

/** Loading and pinning other tiles, as `TileCache` does it. */
export interface TilePins {
  /** Loads the tile if need be and pins it; gives its word. */
  pin(tile: TileAddress): Promise<Result<number, TerrainError>>;
  /** Ends the pin of `pin`. */
  unpin(word: number): void;
}

/** One direction of the place of a fine tile over its coarse ones. */
interface Span {
  /** The first coarse tile, and whether the one after it is read too. */
  readonly tile: number;
  readonly isTwo: boolean;
  /** Fine cells from the edge of the first coarse tile. */
  readonly from: number;
  /** The last coarse cell inside the frame, from the same edge. */
  readonly last: number;
}

/** Fine cells `from` to `from + 511` over coarse ones of 2 to the power `steps`; `cells` in the frame. */
function spanOf(fineTile: number, steps: number, cells: number, isBetween: boolean): Span {
  const start = fineTile * COLS;
  // A height at the edge of a coarse cell lies between that cell and the one beside it.
  const reach = isBetween ? 1 : 0;
  const lowest = max(0, floor(start / (1 << steps)) - reach);
  const highest = min(cells - 1, ((start + COLS - 1) >> steps) + reach);
  const tile = floor(lowest / COLS);
  return {
    tile,
    isTwo: floor(highest / COLS) > tile,
    from: start - tile * (COLS << steps),
    last: min(2 * COLS - 1, cells - 1 - tile * COLS),
  };
}

/** Makes the tiles that no file has. */
export class VirtualTileSource implements TileSource {
  readonly #map: PageMap;
  readonly #tables: SharedTables;
  readonly #kernels: TileKernels;
  readonly #pins: TilePins;

  /** Tiles for the levels below the native ones of `map`; `pins` loads what they are made from. */
  constructor(map: PageMap, tables: SharedTables, kernels: TileKernels, pins: TilePins) {
    this.#map = map;
    this.#tables = tables;
    this.#kernels = kernels;
    this.#pins = pins;
  }

  /** Makes a tile finer than the native level of its layer; others are absent. */
  async load(
    tile: TileAddress,
    slot: number,
  ): Promise<Result<'loaded' | 'constant' | 'absent', TerrainError>> {
    const { frame } = this.#map;
    const native = this.#map.nativeLevel(tile.kind);
    const steps = native - tile.level;
    if (steps <= 0) return ok('absent');
    const cellBytes = cellBytesOf(tile.kind);
    const x = spanOf(tile.col, steps, cellsAtLevel(frame.cols, native), cellBytes === 2);
    const y = spanOf(tile.row, steps, cellsAtLevel(frame.rows, native), cellBytes === 2);
    const words: number[] = [];
    const sources: (SharedSource | null)[] = [];
    let rank = 0;
    try {
      for (const [up, right] of [
        [0, 0],
        [0, 1],
        [1, 0],
        [1, 1],
      ] as const) {
        if ((up === 1 && !y.isTwo) || (right === 1 && !x.isTwo)) {
          sources.push(null); // the kernel reads no cell of it
          continue;
        }
        const under = this.#map.tile(tile.kind, PLANE.value, native, x.tile + right, y.tile + up);
        const pinned = await this.#pins.pin(under);
        if (!pinned.ok) return pinned;
        words.push(pinned.value);
        sources.push(this.#sourceOf(under, pinned.value));
        rank = max(rank, this.#tables.sourceRank[under.page] ?? 15);
      }
      const place: UpsamplePlace = {
        cols: COLS,
        steps,
        col0: x.from,
        row0: y.from,
        lastCol: x.last,
        lastRow: y.last,
      };
      const made = this.#kernels.upsample(sources, place, cellBytes, slot);
      const isPartial = this.#clearOutside(tile, cellBytes, slot);
      setColumns(this.#tables, tile.page, {
        base: made.base,
        shift: made.shift,
        minQ: made.minQ,
        maxQ: made.maxQ,
        crc: 0,
        flags: isPartial || made.valid < COLS * COLS ? TILE_FLAG.hasNoData : 0,
        sourceRank: rank,
        codec: 0,
      });
      const isOne = made.valid === 0 || (made.minQ === made.maxQ && made.valid === COLS * COLS);
      return ok(isOne && !isPartial ? 'constant' : 'loaded');
    } finally {
      for (const word of words) this.#pins.unpin(word);
    }
  }

  /** A pinned coarse tile as the kernel takes it. */
  #sourceOf(tile: TileAddress, word: number): SharedSource | null {
    const base = this.#tables.base[tile.page] ?? 0;
    const shift = this.#tables.shift[tile.page] ?? 0;
    const half = halfOf(word);
    if (half >= 0) return { offset: halfOffset(this.#tables, half), base, shift };
    const q = this.#tables.minQ[tile.page] ?? 0;
    if (q === LAYER_KINDS[tile.kind]?.noData) return null;
    return { offset: 0, base: base + (q << shift), shift: 0 };
  }

  /** Takes the cells outside the frame out of the slot, as a file has them; whether there are any. */
  #clearOutside(tile: TileAddress, cellBytes: 1 | 2, slot: number): boolean {
    const { frame } = this.#map;
    const cols = min(COLS, cellsAtLevel(frame.cols, tile.level) - tile.col * COLS);
    const rows = min(COLS, cellsAtLevel(frame.rows, tile.level) - tile.row * COLS);
    if (cols === COLS && rows === COLS) return false;
    const { memory } = this.#tables;
    const cells =
      cellBytes === 2 ? u16At(memory, slot, COLS * COLS) : u8At(memory, slot, COLS * COLS);
    const noData = cellBytes === 2 ? 0xffff : 0xff;
    for (let row = 0; row < rows; row += 1) cells.fill(noData, row * COLS + cols, (row + 1) * COLS);
    cells.fill(noData, rows * COLS);
    return true;
  }
}
