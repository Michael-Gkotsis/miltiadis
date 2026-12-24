/**
 * Slope tiles, made from the heights of a tile and those around it and kept in the pool like any other
 * (M2 plan 4.11, 4.15; IMP-08).
 *
 * @remarks
 * Owns: `SlopeTileSource`, the link of the chain that makes them, and the stamp of what each was made from.
 * Does not own: the bands (`tk_slope_band_tile`); loading the heights (`tile-cache.ts`).
 * Runs in: terrain workers, Node. No DOM, no Node imports.
 */
import { GRID_TILE_CELLS, ok, tilesAtLevel, type Result } from '@miltiadis/domain';
import { PLANE } from '../gridstore/format.ts';
import { crc32Ts } from '../kernels/ts/crc32.ts';
import { NO_BAND } from '../kernels/ts/slope.ts';
import type { TerrainError } from '../ports/byte-source.ts';
import type { TileLoad, TileSource } from '../ports/tile-source.ts';
import { DERIVED_KIND, derivedIndex, type PageMap } from './page-table.ts';
import type { SharedTables, TileAddress } from './page-table.ts';
import type { TileKernels } from './tile-kernels.ts';
import type { TilePins } from './virtual-tile.ts';

/** Raised when the edges of the bands or the method change, so that no tile made before is taken. */
const SLOPE_VERSION = 1;
const ELEVATION = 0;
const CELLS = GRID_TILE_CELLS * GRID_TILE_CELLS;
const NEIGHBOURS = [-1, 0, 1] as const;

/** Makes the slope tiles of a frame. */
export class SlopeTileSource implements TileSource {
  readonly #map: PageMap;
  readonly #tables: SharedTables;
  readonly #kernels: TileKernels;
  readonly #pins: TilePins;

  /** Slopes of the heights of `map`; `pins` loads them. */
  constructor(map: PageMap, tables: SharedTables, kernels: TileKernels, pins: TilePins) {
    this.#map = map;
    this.#tables = tables;
    this.#kernels = kernels;
    this.#pins = pins;
  }

  /** Makes a slope tile; tiles of other kinds are absent. */
  async load(tile: TileAddress, slot: number): Promise<Result<TileLoad, TerrainError>> {
    if (tile.kind !== DERIVED_KIND.slope) return ok('absent');
    const { frame } = this.#map;
    const [cols, rows] = [frame.cols, frame.rows].map((cells) => tilesAtLevel(cells, tile.level));
    const words: number[] = [];
    // The version, then the checksums of the nine tiles; one beyond the frame counts as 0.
    const stamp = new Uint32Array(10).fill(SLOPE_VERSION, 0, 1);
    try {
      let at = 0;
      for (const up of NEIGHBOURS) {
        for (const right of NEIGHBOURS) {
          at += 1;
          const [col, row] = [tile.col + right, tile.row + up];
          if (col < 0 || row < 0 || col >= (cols ?? 0) || row >= (rows ?? 0)) continue;
          const under = this.#map.tile(ELEVATION, PLANE.value, tile.level, col, row);
          const pinned = await this.#pins.pin(under);
          if (!pinned.ok) return pinned;
          words.push(pinned.value);
          stamp[at] = this.#tables.crc[under.page] ?? 0;
        }
      }
      const { level, col, row } = tile;
      const groundPage = this.#map.tile(ELEVATION, PLANE.value, level, 0, 0).page;
      const bands = this.#kernels.slope({ groundPage, frame, level, col, row }, slot);
      this.#tables.derivedStamp[derivedIndex(tile.page)] = crc32Ts(new Uint8Array(stamp.buffer));
      const isOne = bands.valid === 0 || (bands.least === bands.most && bands.valid === CELLS);
      return ok(isOne ? { constant: bands.valid === 0 ? NO_BAND : bands.least } : 'loaded');
    } finally {
      for (const word of words) this.#pins.unpin(word);
    }
  }
}
