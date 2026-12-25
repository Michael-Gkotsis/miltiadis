/**
 * A raw raster of 32-bit floats, read as tiles of the grid (M2 plan 3.1).
 *
 * @remarks
 * Owns: turning rows that run from the north edge into tiles that count from the south-west.
 * Does not own: the warp that makes the raster (`../steps/grid.ts`) or what a value means.
 * Runs in: Node 24 and 26 only.
 *
 * UNITS: little-endian Float32, row after row from the north edge (the ENVI format of GDAL).
 *
 * Memory holds one row of tiles, which tiles asked for from west to east share.
 */
import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import { endianness } from 'node:os';
import { DataError, GRID_TILE_CELLS, InvariantError } from '@miltiadis/domain';

/** An open raster of `cols` by `rows` cells. */
export class RawRaster {
  readonly #file: number;
  readonly #cols: number;
  readonly #rows: number;
  readonly #strip: Float32Array;
  #stripRow0 = -1;

  /**
   * Opens the raster at `path`.
   *
   * @throws DataError `pack.raster-size` when the file is not `cols` by `rows` cells.
   */
  constructor(path: string, cols: number, rows: number) {
    if (endianness() !== 'LE') throw new InvariantError('pack.big-endian');
    this.#file = openSync(path, 'r');
    this.#cols = cols;
    this.#rows = rows;
    const { size } = fstatSync(this.#file);
    if (size !== cols * rows * 4) {
      this.close();
      throw new DataError('pack.raster-size', {}, { data: { size, cols, rows } });
    }
    this.#strip = new Float32Array(cols * GRID_TILE_CELLS);
  }

  /** The values of the tile whose south-west cell is `col0`, `row0`; NaN outside the raster. */
  tile(col0: number, row0: number): Float32Array {
    if (row0 !== this.#stripRow0) this.#read(row0);
    const out = new Float32Array(GRID_TILE_CELLS * GRID_TILE_CELLS).fill(NaN);
    const rows = Math.min(GRID_TILE_CELLS, this.#rows - row0);
    const cols = Math.min(GRID_TILE_CELLS, this.#cols - col0);
    for (let row = 0; row < rows; row += 1) {
      // The strip begins at its north edge.
      const from = (rows - 1 - row) * this.#cols + col0;
      out.set(this.#strip.subarray(from, from + cols), row * GRID_TILE_CELLS);
    }
    return out;
  }

  #read(row0: number): void {
    const rows = Math.min(GRID_TILE_CELLS, this.#rows - row0);
    const bytes = new Uint8Array(this.#strip.buffer, 0, rows * this.#cols * 4);
    const at = (this.#rows - row0 - rows) * this.#cols * 4;
    for (let done = 0; done < bytes.length;) {
      const read = readSync(this.#file, bytes, done, bytes.length - done, at + done);
      if (read === 0) throw new DataError('pack.raster-size');
      done += read;
    }
    this.#stripRow0 = row0;
  }

  close(): void {
    closeSync(this.#file);
  }
}
