/**
 * The heights of a finished pack at any place, for comparing other heights with them (M2 plan 4.16).
 *
 * @remarks
 * Owns: `GroundHeight`: finding, decoding and keeping the tiles of the native level, and the height between
 * four cells.
 * Does not own: the file (`grid-file.ts`); heights for analysis, which the terrain engine reads itself.
 * Runs in: Node 24 and 26, and an Electron utility process.
 */
import { cellsAtLevel, GRID_TILE_CELLS, tilesAtLevel } from '@miltiadis/domain';
import { PLANE, tileKey } from '@miltiadis/terrain';
import type { TileCells } from '@miltiadis/terrain/kernels';
import type { GridFile } from './grid-file.ts';
import type { GridKernels } from './kernels.ts';

interface Tile {
  readonly cells: TileCells;
  readonly baseCm: number;
  readonly shift: number;
}

/** Tiles kept: two rows of the widest grid that a pack can have. */
const KEPT = 256;

/** Reads heights from the file of a pack's elevation layer. */
export class GroundHeight {
  readonly #file: GridFile;
  readonly #kernels: GridKernels;
  readonly #level: number;
  readonly #cellMm: number;
  readonly #cols: number;
  readonly #rows: number;
  readonly #places = new Map<number, number>();
  readonly #tiles = new Map<number, Tile | null>();

  /** The heights of level `level` of `file`, which has it everywhere. */
  constructor(file: GridFile, level: number, kernels: GridKernels) {
    const { frame } = file.header;
    this.#file = file;
    this.#kernels = kernels;
    this.#level = level;
    this.#cellMm = frame.cellMm * 2 ** level;
    this.#cols = cellsAtLevel(frame.cols, level);
    this.#rows = cellsAtLevel(frame.rows, level);
    file.index.keys.forEach((key, i) => this.#places.set(key, i));
  }

  /** The height in metres at a place counted in millimetres from the south-west corner, or NaN. */
  at(xMm: number, yMm: number): number {
    const x = Math.min(this.#cols - 1, Math.max(0, xMm / this.#cellMm - 0.5));
    const y = Math.min(this.#rows - 1, Math.max(0, yMm / this.#cellMm - 0.5));
    const [col, row] = [Math.floor(x), Math.floor(y)];
    const [right, up] = [Math.min(this.#cols - 1, col + 1), Math.min(this.#rows - 1, row + 1)];
    const [fx, fy] = [x - col, y - row];
    const south = this.#cell(col, row) * (1 - fx) + this.#cell(right, row) * fx;
    const north = this.#cell(col, up) * (1 - fx) + this.#cell(right, up) * fx;
    return south * (1 - fy) + north * fy;
  }

  #cell(col: number, row: number): number {
    const [x, y] = [Math.floor(col / GRID_TILE_CELLS), Math.floor(row / GRID_TILE_CELLS)];
    const tile = this.#tile(y * tilesAtLevel(this.#file.header.frame.cols, this.#level) + x);
    const q = tile?.cells[(row % GRID_TILE_CELLS) * GRID_TILE_CELLS + (col % GRID_TILE_CELLS)];
    if (tile === null || q === undefined || q === this.#file.header.noData) return NaN;
    return (tile.baseCm + q * 2 ** tile.shift) / 100;
  }

  #tile(index: number): Tile | null {
    const key = tileKey(PLANE.value, this.#level, index);
    const kept = this.#tiles.get(key);
    if (kept !== undefined) return kept;
    const place = this.#places.get(key);
    const { bases, shifts } = this.#file.index;
    const tile =
      place === undefined
        ? null
        : {
            cells: this.#file.tile(place, this.#kernels),
            baseCm: bases[place] ?? 0,
            shift: shifts[place] ?? 0,
          };
    const [oldest] = this.#tiles.keys();
    if (this.#tiles.size >= KEPT && oldest !== undefined) this.#tiles.delete(oldest);
    this.#tiles.set(key, tile);
    return tile;
  }
}
