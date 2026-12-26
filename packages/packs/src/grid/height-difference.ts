/**
 * How far the heights of a pack are from those of the files it was made of (M2 plan 1.9; ADR-0088).
 *
 * @remarks
 * Owns: the heights as a pack holds them, laying them onto the cells of a source, and the figures of the
 * comparison.
 * Does not own: making the heights (`../steps/grid.ts`) or what the manifest says of them
 * (`docs/formats/terrain-pack-manifest-v4.md`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * The comparison stands on the cells of the source, not on those of the pack: only there is the height of
 * the source its own, without a value made up between cells. It is the height that the pack gives at that
 * place, in whole centimetres and in straight lines between cells, as the tools of the map read it.
 *
 * Every cell is compared, in strips, so that neither memory nor the disk grows with the source.
 */
import { closeSync, fstatSync, openSync, readFileSync, readSync, rmSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import {
  DataError,
  err,
  ok,
  type PackManifest,
  type Result,
  type UserError,
} from '@miltiadis/domain';
import { ABOVE_GROUND_MAX, aboveGroundOf, heightCmOf } from '@miltiadis/terrain';
import * as z from 'zod/mini';
import type { GdalRunner } from '../gdal/runner.ts';
import { EXACT_PLACES, NO_DATA } from './raw-raster.ts';

/** The figures of one source; null when no cell of it was compared. */
export type HeightDifference = PackManifest['sources'][number]['difference'];

/** The heights that a pack was made of and those it holds. */
export interface ComparedHeights {
  /** The raw raster of the pack, whose heights are whole centimetres (`roundToCentimetres`). */
  readonly pack: string;
  /** The coordinate system of `box`. */
  readonly crs: string;
  /** West, south, east and north of the pack, in metres. */
  readonly box: readonly [number, number, number, number];
  /** The files, of which a later one lies on top. */
  readonly sources: readonly string[];
}

/** Cells that are read at once. */
const STRIP_CELLS = 8 * 1024 * 1024;

/** Differences from this size on share one step of the count behind `p95Mm`: 65 m. */
const COUNTED_MM = 65_536;

const Info = z.object({
  size: z.tuple([z.number(), z.number()]),
  geoTransform: z.optional(z.array(z.number())),
  coordinateSystem: z.optional(z.object({ wkt: z.string() })),
});
type Info = z.infer<typeof Info>;

/** What GDAL says of the raster at `path`. */
async function infoOf(path: string, runner: GdalRunner): Promise<Result<Info, UserError>> {
  const run = await runner.run('gdalinfo', ['-json', '-nomd', '-noct', path]);
  return run.ok ? ok(Info.parse(JSON.parse(run.value.stdout))) : run;
}

/** Whether `other` may hold a cell in `one` or beside it: not when two straight rasters of one system lie apart. */
function mayTouch(one: Info, other: Info): boolean {
  const [a, b] = [one.geoTransform, other.geoTransform];
  if (a === undefined || b === undefined) return true;
  if (one.coordinateSystem?.wkt !== other.coordinateSystem?.wkt) return true;
  return ([0, 1] as const).every((axis) => {
    const spanOf = (transform: readonly number[], size: Info['size']) => {
      const [from = 0, x = 0, y = 0] = transform.slice(3 * axis, 3 * axis + 3);
      const ends = [from, from + x * size[0], from + y * size[1], from + x * size[0] + y * size[1]];
      return { least: Math.min(...ends), most: Math.max(...ends), cell: Math.abs(x) + Math.abs(y) };
    };
    const [own, its] = [spanOf(a, one.size), spanOf(b, other.size)];
    const near = 2 * Math.max(own.cell, its.cell);
    return its.least <= own.most + near && its.most >= own.least - near;
  });
}

const isNoData = (value: number): boolean => value === NO_DATA || Number.isNaN(value);

/**
 * Gives every height of the raw raster at `path` the value that `stored` makes of it and of the height at the
 * same place in the raw raster at `below`. Places without a height in either have none.
 */
function rewrite(
  path: string,
  below: string,
  stored: (height: number, ground: number) => number,
): void {
  const [file, under] = [openSync(path, 'r+'), openSync(below, 'r')];
  try {
    const { size } = fstatSync(file);
    const [values, ground] = [new Float32Array(1024 * 1024), new Float32Array(1024 * 1024)];
    const [bytes, groundBytes] = [new Uint8Array(values.buffer), new Uint8Array(ground.buffer)];
    for (let at = 0; at < size;) {
      const most = Math.min(bytes.length, size - at);
      const read = readSync(file, bytes, 0, most, at);
      if (read === 0 || read % 4 !== 0 || readSync(under, groundBytes, 0, read, at) !== read) {
        throw new DataError('pack.raster-size');
      }
      for (let i = 0; i < read / 4; i += 1) {
        const [height = NO_DATA, lower = NO_DATA] = [values[i], ground[i]];
        values[i] = isNoData(height) || isNoData(lower) ? NO_DATA : stored(height, lower);
      }
      writeSync(file, bytes, 0, read, at);
      at += read;
    }
  } finally {
    closeSync(file);
    closeSync(under);
  }
}

/** Rounds the heights in the raw raster at `path` as the grid of a pack holds them. */
export function roundToCentimetres(path: string): void {
  rewrite(path, path, (height) => heightCmOf(height) / 100);
}

/**
 * Turns the heights of the surface in the raw raster at `path` into those that a pack gives: the ground in
 * whole centimetres and what stands on it in quarter metres, up to 63.5 m. `ground` is not rounded yet.
 */
export function roundSurface(path: string, ground: string): void {
  rewrite(path, ground, (height, lower) => {
    const quarters = Math.min(aboveGroundOf(height - lower), ABOVE_GROUND_MAX);
    return heightCmOf(lower) / 100 + quarters / 4;
  });
}

/** Columns and rows of a file, from its upper left cell. */
interface Window {
  readonly col0: number;
  readonly row0: number;
  readonly cols: number;
  readonly rows: number;
}

/** The part of `source`, of which GDAL says `whole`, that lies around the pack; null when none does. */
async function windowOf(
  source: string,
  whole: Info,
  { crs, box }: ComparedHeights,
  runner: GdalRunner,
  workDir: string,
): Promise<Result<Window | null, UserError>> {
  const [cols, rows] = whole.size;
  const [west = 0, across = 1, xr = 0, north = 0, yc = 0, down = -1] = whole.geoTransform ?? [];
  // GDAL clips a straight raster only by a box.
  if (xr !== 0 || yc !== 0) return ok({ col0: 0, row0: 0, cols, rows });
  // The box may reach far beyond the source: a virtual raster of any size costs nothing.
  const clip = join(workDir, 'around.vrt');
  const run = await runner.run('gdal', [
    ...['raster', 'clip', '-q', '--overwrite', '--allow-bbox-outside-source', '--of', 'VRT'],
    ...['--bbox', box.join(','), '--bbox-crs', crs, source, clip],
  ]);
  if (!run.ok) return run;
  const around = await infoOf(clip, runner);
  if (!around.ok) return around;
  const [left = 0, , , top = 0] = around.value.geoTransform ?? [];
  const from = [Math.round((left - west) / across), Math.round((top - north) / down)] as const;
  const [col0, row0] = [Math.max(0, from[0]), Math.max(0, from[1])];
  const inside = {
    col0,
    row0,
    cols: Math.min(cols, from[0] + around.value.size[0]) - col0,
    rows: Math.min(rows, from[1] + around.value.size[1]) - row0,
  };
  return ok(inside.cols > 0 && inside.rows > 0 ? inside : null);
}

/** The count of the differences of one source. */
class Differences {
  readonly #counts = new Uint32Array(COUNTED_MM);
  #squares = 0;
  #largest = 0;
  #places = 0;

  add(metres: number): void {
    const mm = Math.abs(metres) * 1000;
    const step = Math.min(COUNTED_MM - 1, Math.ceil(mm - 0.5));
    this.#counts[step] = (this.#counts[step] ?? 0) + 1;
    this.#squares += mm * mm;
    this.#largest = Math.max(this.#largest, mm);
    this.#places += 1;
  }

  figures(): HeightDifference {
    if (this.#places === 0) return null;
    let below = 0;
    const p95 = this.#counts.findIndex((count) => (below += count) >= this.#places * 0.95);
    const largestMm = Math.round(this.#largest);
    return {
      rmsMm: Math.round(Math.sqrt(this.#squares / this.#places)),
      p95Mm: p95 === COUNTED_MM - 1 ? largestMm : p95,
      largestMm,
      places: this.#places,
    };
  }
}

/** Compares the heights of the pack with those of the source at `index`. */
async function compareOne(
  heights: ComparedHeights,
  infos: readonly Info[],
  index: number,
  runner: GdalRunner,
  workDir: string,
): Promise<Result<HeightDifference, UserError>> {
  const source = heights.sources[index] ?? '';
  const whole = infos[index];
  if (whole === undefined) return ok(null);
  const above = heights.sources.filter((_, i) => {
    const other = infos[i];
    return i > index && other !== undefined && mayTouch(whole, other);
  });
  const window = await windowOf(source, whole, heights, runner, workDir);
  if (!window.ok) return window;
  const found = new Differences();
  if (window.value === null) return ok(null);
  const { col0, row0, cols, rows } = window.value;
  const cells = join(workDir, 'cells.vrt');

  /** What `inputs` hold on the cells of the strip. */
  const onCells = async (
    name: string,
    inputs: readonly string[],
    how: readonly string[],
  ): Promise<Result<Float32Array, UserError>> => {
    const path = join(workDir, `${name}.bin`);
    const empty = await runner.run('gdal', [
      ...['raster', 'create', '-q', '--overwrite', '--of', 'ENVI', '--ot', 'Float32'],
      ...['--nodata', String(NO_DATA), '--burn', String(NO_DATA), '--like', cells, path],
    ]);
    if (!empty.ok) return empty;
    const run = await runner.run('gdalwarp', ['-q', ...how, ...EXACT_PLACES, ...inputs, path]);
    if (!run.ok) return run;
    return ok(new Float32Array(new Uint8Array(readFileSync(path)).buffer));
  };

  const most = Math.max(1, Math.floor(STRIP_CELLS / cols));
  for (let start = 0; start < rows; start += most) {
    // One more row on each side, so that the edge of a source above is seen from both strips.
    const [first, last] = [Math.max(0, start - 1), Math.min(rows, start + most + 1)];
    const strip = [col0, row0 + first, cols, last - first].join(',');
    const cut = await runner.run('gdal', [
      ...['raster', 'clip', '-q', '--overwrite', '--of', 'VRT', '--window', strip, source, cells],
    ]);
    if (!cut.ok) return cut;
    const own = await onCells('source', [source], ['-r', 'near']);
    if (!own.ok) return own;
    // The cells of the source may be larger than those of the pack; without the scale GDAL would then average.
    const straight = ['-r', 'bilinear', '-wo', 'XSCALE=1', '-wo', 'YSCALE=1'];
    const pack = await onCells('pack', [heights.pack], straight);
    if (!pack.ok) return pack;
    const over = above.length === 0 ? ok(null) : await onCells('above', above, ['-r', 'near']);
    if (!over.ok) return over;

    const isCovered = (row: number, col: number): boolean => {
      if (over.value === null) return false;
      for (let r = Math.max(0, row - 1); r <= Math.min(last - first - 1, row + 1); r += 1) {
        for (let c = Math.max(0, col - 1); c <= Math.min(cols - 1, col + 1); c += 1) {
          if (over.value[r * cols + c] !== NO_DATA) return true;
        }
      }
      return false;
    };
    for (let row = start - first; row < Math.min(rows, start + most) - first; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const [here = NaN, there = NaN] = [
          own.value[row * cols + col],
          pack.value[row * cols + col],
        ];
        if (here === NO_DATA || there === NO_DATA || Number.isNaN(here - there)) continue;
        if (!isCovered(row, col)) found.add(here - there);
      }
    }
  }
  return ok(found.figures());
}

/** One set of figures for the files of one source: the worst of each. */
export function worstOf(figures: readonly HeightDifference[]): HeightDifference {
  const known = figures.filter((one) => one !== null);
  if (known.length === 0) return null;
  const most = (of: 'rmsMm' | 'p95Mm' | 'largestMm'): number =>
    Math.max(...known.map((one) => one[of]));
  return {
    rmsMm: most('rmsMm'),
    p95Mm: most('p95Mm'),
    largestMm: most('largestMm'),
    places: known.reduce((sum, { places }) => sum + places, 0),
  };
}

/** The figures of every source, in their order. The files it writes into `workDir` are gone afterwards. */
export async function heightDifferences(
  heights: ComparedHeights,
  runner: GdalRunner,
  workDir: string,
): Promise<Result<HeightDifference[], UserError>> {
  const figures: HeightDifference[] = [];
  const infos: Info[] = [];
  try {
    for (const source of heights.sources) {
      const info = await infoOf(source, runner);
      if (!info.ok) return info;
      infos.push(info.value);
    }
    for (const index of heights.sources.keys()) {
      const one = await compareOne(heights, infos, index, runner, workDir);
      if (!one.ok) return err(one.error);
      figures.push(one.value);
    }
    return ok(figures);
  } finally {
    const rasters = ['source', 'pack', 'above'].flatMap((name) => [`${name}.bin`, `${name}.hdr`]);
    for (const name of [...rasters, 'around.vrt', 'cells.vrt']) {
      rmSync(join(workDir, name), { force: true });
    }
  }
}
