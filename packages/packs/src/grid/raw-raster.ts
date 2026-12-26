/**
 * A raw raster of 32-bit floats, read as tiles of the grid (M2 plan 3.1).
 *
 * @remarks
 * Owns: the warp that makes one, turning rows that run from the north edge into tiles that count from the
 * south-west and back, and the GeoTIFF of a raw raster.
 * Does not own: which cells and inputs (`../steps/grid.ts`, `../patch/make-patch.ts`) or what a value means.
 * Runs in: Node 24 and 26 only.
 *
 * UNITS: little-endian Float32, row after row from the north edge (the ENVI format of GDAL).
 *
 * Memory holds one row of tiles, which tiles asked for from west to east share.
 */
import {
  closeSync,
  fstatSync,
  ftruncateSync,
  openSync,
  readSync,
  rmSync,
  writeFileSync,
  writeSync,
} from 'node:fs';
import { endianness } from 'node:os';
import {
  DataError,
  GRID_TILE_CELLS,
  InvariantError,
  type Result,
  type UserError,
} from '@miltiadis/domain';
import type { GdalOutput, GdalRunner } from '../gdal/runner.ts';

/** The value of a cell that no input covers (M1 plan 3.5). */
export const NO_DATA = -9999;

/** Tells `gdalwarp` to work out the place of every cell; it guesses within an eighth of a cell else. */
export const EXACT_PLACES: readonly string[] = ['-et', '0'];

/** The cells that a warp fills. */
export interface RawCells {
  /** The coordinate system, such as `EPSG:32635`. */
  readonly crs: string;
  /** West, south, east and north in it, in metres. */
  readonly box: readonly [number, number, number, number];
  readonly cols: number;
  readonly rows: number;
  /** GDAL's name of the way to take a value between the cells of an input. */
  readonly resampling: string;
  /** The value of the inputs that stands for no data, or none, whatever the file says. */
  readonly sourceNoData?: number | 'none';
  /** Reads the cells of the inputs themselves, and not smaller copies that a file may hold. */
  readonly isFullDetail?: boolean;
  /** Works out the place of every cell instead of every few: slower, and nothing is shifted. */
  readonly isExact?: boolean;
}

/** Warps `inputs`, of which a later one lies on top, into a raw raster at `path`. */
export function warpRaw(
  runner: GdalRunner,
  inputs: readonly string[],
  path: string,
  {
    crs,
    box,
    cols,
    rows,
    resampling,
    sourceNoData,
    isExact = false,
    isFullDetail = false,
  }: RawCells,
): Promise<Result<GdalOutput, UserError>> {
  return runner.run('gdalwarp', [
    ...['-q', '-overwrite', '-t_srs', crs, '-te', ...box.map(String)],
    ...['-ts', String(cols), String(rows), '-r', resampling, '-ot', 'Float32'],
    ...(isExact ? EXACT_PLACES : []),
    ...(isFullDetail ? ['-ovr', 'NONE'] : []),
    ...(sourceNoData === undefined ? [] : ['-srcnodata', String(sourceNoData)]),
    ...['-dstnodata', String(NO_DATA), '-of', 'ENVI', ...inputs, path],
  ]);
}

/** Turns the raw raster `raw`, a `.bin` file, into the GeoTIFF `path`, and removes it. */
export async function tiffOfRaw(
  runner: GdalRunner,
  raw: string,
  path: string,
  { crs, box, cols, rows, noData }: Omit<RawCells, 'resampling'> & { readonly noData: number },
): Promise<Result<GdalOutput, UserError>> {
  const header = ['ENVI', `samples = ${String(cols)}`, `lines = ${String(rows)}`, 'bands = 1'];
  header.push('data type = 4', 'interleave = bsq', 'byte order = 0', '');
  writeFileSync(`${raw.slice(0, -'.bin'.length)}.hdr`, header.join('\n'));
  const made = await runner.run('gdal', [
    ...['raster', 'pipeline', '--quiet', '!', 'read', raw],
    ...['!', 'edit', '--crs', crs, '--bbox', box.join(','), '--nodata', String(noData)],
    ...['!', 'write', '--overwrite', '--of', 'GTiff', '--co', 'TILED=YES'],
    ...['--co', 'COMPRESS=DEFLATE', '--co', 'PREDICTOR=3', '--co', 'BIGTIFF=IF_SAFER', path],
  ]);
  rmSync(raw, { force: true });
  return made;
}

/** The value of a cell that `SparseRaster` was not given: what a file holds where nobody wrote. */
export const NOT_WRITTEN = 0;

/** A raw raster that is written by tiles, in any order; tiles without a value take no room on the disk. */
export class SparseRaster {
  readonly path: string;
  readonly #file: number;
  readonly #cols: number;
  readonly #rows: number;

  constructor(path: string, cols: number, rows: number) {
    if (endianness() !== 'LE') throw new InvariantError('pack.big-endian');
    [this.path, this.#cols, this.#rows] = [path, cols, rows];
    this.#file = openSync(path, 'w');
    ftruncateSync(this.#file, cols * rows * 4);
  }

  /** Writes the tile whose south-west cell is `col0`, `row0`; a cell without a value is NaN. */
  write(col0: number, row0: number, values: Float32Array): void {
    if (values.every(Number.isNaN)) return;
    const rows = Math.min(GRID_TILE_CELLS, this.#rows - row0);
    const cols = Math.min(GRID_TILE_CELLS, this.#cols - col0);
    for (let row = 0; row < rows; row += 1) {
      const from = row * GRID_TILE_CELLS;
      const line = values.slice(from, from + cols).map((value) => {
        if (Number.isNaN(value)) return NOT_WRITTEN;
        // A height of exactly that value moves by a tenth of a millimetre.
        return value === NOT_WRITTEN ? 0.0001 : value;
      });
      const bytes = new Uint8Array(line.buffer);
      const at = ((this.#rows - 1 - row0 - row) * this.#cols + col0) * 4;
      for (let done = 0; done < bytes.length;) {
        done += writeSync(this.#file, bytes, done, bytes.length - done, at + done);
      }
    }
  }

  close(): void {
    closeSync(this.#file);
  }
}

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
