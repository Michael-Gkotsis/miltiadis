/**
 * Tells holes in the heights from ground that lies open, in a raster whose gaps were filled.
 *
 * @remarks
 * Owns: which gaps stay filled, and emptying the others.
 * Does not own: the filling (`gdal raster fill-nodata`, `../steps/elevation.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * Filling a gap from its edges is right when heights lie all round it. Beyond the last heights of a pack it only
 * pulls their last row outwards, as stripes that look like ridges.
 *
 * UNITS: raw rasters of little-endian Float32, row after row from the north edge (the ENVI format of GDAL).
 *
 * Memory holds one row of each raster, and for each row the runs of cells in a gap.
 */
import { closeSync, openSync, readSync, writeSync } from 'node:fs';
import { DataError } from '@miltiadis/domain';

/** Two copies of one raster of `cols` by `rows` cells, whose gaps were filled from near and from far. */
export interface FilledRasters {
  /** Filled over a few cells; what is still empty here is a gap that counts. */
  readonly near: string;
  /** Filled as far as a hole may reach. It is changed in place. */
  readonly far: string;
  readonly cols: number;
  readonly rows: number;
  /** What a cell without a height holds. */
  readonly noData: number;
}

/** The runs of cells in gaps, joined with those that they touch above. */
class Gaps {
  readonly rows: number[] = [];
  readonly from: number[] = [];
  readonly to: number[] = [];
  readonly #above: number[] = [];
  readonly #open: boolean[] = [];

  add(row: number, from: number, to: number, isOpen: boolean): number {
    const run = this.rows.length;
    this.rows.push(row);
    this.from.push(from);
    this.to.push(to);
    this.#above.push(run);
    this.#open.push(isOpen);
    return run;
  }

  #first(run: number): number {
    let at = run;
    for (;;) {
      const above = this.#above[at] ?? at;
      if (above === at) return at;
      // Halves the way for the next time.
      this.#above[at] = this.#above[above] ?? above;
      at = above;
    }
  }

  join(one: number, other: number): void {
    const [a, b] = [this.#first(one), this.#first(other)];
    if (a === b) return;
    const [low, high] = a < b ? [a, b] : [b, a];
    this.#above[high] = low;
    this.#open[low] = this.#open[low] === true || this.#open[high] === true;
  }

  isOpen(run: number): boolean {
    return this.#open[this.#first(run)] === true;
  }
}

/**
 * Empties the gaps of `far` that reach the edge of the raster, or that are too wide to be filled whole. The cells
 * that `near` has filled stay.
 *
 * @throws DataError `pack.raster-size` when a file is shorter than its raster.
 */
export function emptyOpenGround({ near, far, cols, rows, noData }: FilledRasters): void {
  const [nearFile, farFile] = [openSync(near, 'r'), openSync(far, 'r+')];
  const [nearRow, farRow] = [new Float32Array(cols), new Float32Array(cols)];
  const read = (file: number, into: Float32Array, row: number): void => {
    const bytes = new Uint8Array(into.buffer);
    for (let done = 0; done < bytes.length;) {
      const count = readSync(file, bytes, done, bytes.length - done, row * bytes.length + done);
      if (count === 0) throw new DataError('pack.raster-size');
      done += count;
    }
  };
  const empty = Math.fround(noData);
  const gaps = new Gaps();
  try {
    let [above, belowAbove] = [0, 0];
    for (let row = 0; row < rows; row += 1) {
      read(nearFile, nearRow, row);
      if (!nearRow.includes(empty)) {
        above = belowAbove = gaps.rows.length;
        continue;
      }
      read(farFile, farRow, row);
      const first = gaps.rows.length;
      for (let col = 0; col < cols; col += 1) {
        if (nearRow[col] !== empty) continue;
        const from = col;
        let isOpen = row === 0 || row === rows - 1 || col === 0;
        for (; col < cols && nearRow[col] === empty; col += 1) isOpen ||= farRow[col] === empty;
        const run = gaps.add(row, from, col, isOpen || col === cols);
        // The runs of the row above that share a column with this one.
        while (above < belowAbove && (gaps.to[above] ?? 0) <= from) above += 1;
        for (let i = above; i < belowAbove && (gaps.from[i] ?? 0) < col; i += 1) gaps.join(i, run);
      }
      [above, belowAbove] = [first, gaps.rows.length];
    }
    for (const [run, row] of gaps.rows.entries()) {
      if (!gaps.isOpen(run)) continue;
      const [from, to] = [gaps.from[run] ?? 0, gaps.to[run] ?? 0];
      const bytes = new Uint8Array(new Float32Array(to - from).fill(empty).buffer);
      const at = (row * cols + from) * 4;
      for (let done = 0; done < bytes.length;) {
        done += writeSync(farFile, bytes, done, bytes.length - done, at + done);
      }
    }
  } finally {
    closeSync(nearFile);
    closeSync(farFile);
  }
}
