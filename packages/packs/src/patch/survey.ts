/**
 * One look at the heights of a patch, row by row: which cells it has, and how it meets the heights of the
 * pack along its edge (M2 plan 4.16, step 4).
 *
 * @remarks
 * Owns: `surveyPatch`: the rectangle of the cells with a height, how many inside it have none, and the seam.
 * Does not own: the warp that made the raster (`make-patch.ts`) or words about the seam (the application).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * UNITS: metres in the raster, whole millimetres in the report. An offset is patch minus pack.
 *
 * An edge cell is one with a height that has a cell without one beside it, or the end of the raster. The
 * edge of a hole counts too: the heights of the pack are seen there as well.
 */
import { closeSync, openSync, readSync } from 'node:fs';
import { DataError, type TerrainPatch } from '@miltiadis/domain';
import { DEM_NO_DATA } from '../steps/dem-utm.ts';

/** The height of the pack in metres at the centre of a cell of the raster; NaN where it has none. */
export type PackHeight = (col: number, row: number) => number;

/** What the look found. */
export interface PatchSurvey {
  /** In cells of the raster, column 0 west and row 0 south; null when no cell has a height. */
  readonly covered: {
    readonly col0: number;
    readonly row0: number;
    readonly cols: number;
    readonly rows: number;
  } | null;
  /** Cells inside that rectangle without a height. */
  readonly emptyCells: number;
  readonly seam: TerrainPatch['seam'];
}

/** Rows read at once. */
const STRIP_ROWS = 256;
/** Offsets up to 10 km in steps of a centimetre: more than two heights can lie apart. */
const HISTOGRAM = 1_000_001;

const hasHeight = (value: number | undefined): boolean =>
  value !== undefined && value !== DEM_NO_DATA && !Number.isNaN(value);

/** Looks at the raw raster at `path`, `cols` by `rows` cells of 32-bit floats from the north edge down. */
export function surveyPatch(
  path: string,
  cols: number,
  rows: number,
  packHeight: PackHeight,
): PatchSurvey {
  let [west, east, north, south] = [cols, -1, rows, -1];
  let [filled, samples, sum, squares, largest] = [0, 0, 0, 0, 0];
  const counts = new Uint32Array(HISTOGRAM);
  const file = openSync(path, 'r');
  try {
    const strip = new Float32Array(cols * STRIP_ROWS);
    let stripFrom = -1;
    /** Three rows are looked at together; each is a copy, since the strip moves on. */
    const readRow = (line: number, into: Float32Array): void => {
      if (line < 0 || line >= rows) {
        into.fill(NaN);
        return;
      }
      const from = line - (line % STRIP_ROWS);
      if (from !== stripFrom) {
        const count = Math.min(STRIP_ROWS, rows - from);
        const bytes = new Uint8Array(strip.buffer, 0, count * cols * 4);
        for (let done = 0; done < bytes.length;) {
          const at = from * cols * 4 + done;
          const read = readSync(file, bytes, done, bytes.length - done, at);
          if (read === 0) throw new DataError('pack.raster-size');
          done += read;
        }
        stripFrom = from;
      }
      into.set(strip.subarray((line - from) * cols, (line - from + 1) * cols));
    };
    let [above, own, below] = [0, 1, 2].map(() => new Float32Array(cols)) as [
      Float32Array,
      Float32Array,
      Float32Array,
    ];
    readRow(-1, above);
    readRow(0, own);
    for (let line = 0; line < rows; line += 1) {
      readRow(line + 1, below);
      for (let col = 0; col < cols; col += 1) {
        const height = own[col] ?? NaN;
        if (!hasHeight(height)) continue;
        filled += 1;
        if (col < west) west = col;
        if (col > east) east = col;
        if (line < north) north = line;
        south = line;
        const isEdge =
          !hasHeight(above[col]) ||
          !hasHeight(below[col]) ||
          !hasHeight(own[col - 1]) ||
          !hasHeight(own[col + 1]);
        if (!isEdge) continue;
        const offset = height - packHeight(col, rows - 1 - line);
        if (Number.isNaN(offset)) continue;
        samples += 1;
        sum += offset;
        squares += offset * offset;
        const size = Math.abs(offset);
        if (size > largest) largest = size;
        const bin = Math.min(HISTOGRAM - 1, Math.round(size * 100));
        counts[bin] = (counts[bin] ?? 0) + 1;
      }
      [above, own, below] = [own, below, above];
    }
  } finally {
    closeSync(file);
  }
  const mm = (metres: number): number => Math.round(metres * 1000);
  let bin = 0;
  for (let seen = counts[0] ?? 0; seen < 0.95 * samples; seen += counts[bin] ?? 0) bin += 1;
  const covered =
    filled === 0
      ? null
      : { col0: west, row0: rows - 1 - south, cols: east - west + 1, rows: south - north + 1 };
  return {
    covered,
    emptyCells: covered === null ? 0 : covered.cols * covered.rows - filled,
    seam: {
      samples,
      // Adding 0 turns minus zero, which JSON does not know, into zero.
      meanOffsetMm: samples === 0 ? 0 : mm(sum / samples) + 0,
      rmsOffsetMm: samples === 0 ? 0 : mm(Math.sqrt(squares / samples)),
      p95AbsOffsetMm: Math.min(bin * 10, mm(largest)),
      maxAbsOffsetMm: mm(largest),
    },
  };
}
