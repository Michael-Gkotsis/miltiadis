/**
 * The heights of a finished pack as a raster that a build can read (M16 plan T09).
 *
 * @remarks
 * Owns: `gridRaster`: the cells of the native level of a grid file in a window, as a GeoTIFF on the same cells.
 * Does not own: which packs are joined (`join-packs.ts`), the file (`../grid/grid-file.ts`) or bringing the
 * cells into another pack (`../steps/grid.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * The heights are those that calculations read, not those of the map. On cells of the same size in the same
 * zone the build takes them over unchanged: whole centimetres come back from 32-bit floats as they were.
 *
 * SECURITY: a grid file comes from another person's machine. A damaged one is a `DataError`.
 */
import { closeSync, openSync, rmSync, writeFileSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import {
  GRID_TILE_CELLS,
  ok,
  tilesAtLevel,
  type GridFrame,
  type Result,
  type UserError,
} from '@miltiadis/domain';
import { PLANE, tileKey } from '@miltiadis/terrain';
import type { GdalRunner } from '../gdal/runner.ts';
import { GridFile } from '../grid/grid-file.ts';
import type { GridKernels } from '../grid/kernels.ts';
import { NO_DATA } from '../grid/raw-raster.ts';
import { nativeSides } from '../grid/write-layer.ts';
import { utmEpsg } from '../steps/frame.ts';

/** West, south, east and north, in metres of the zone of the pack. */
export type MetreBox = readonly [west: number, south: number, east: number, north: number];

/** The grid files of a pack that a raster is made of. */
export interface GridSource {
  /** Heights of the ground, or land cover. */
  readonly file: string;
  /** Trees and buildings above that ground at the same level, which are added to it. */
  readonly above?: string;
  readonly level: number;
}

const CELLS = GRID_TILE_CELLS * GRID_TILE_CELLS;

/** Reads the tiles of one file as metres, or as codes; NaN where it holds nothing. */
function tileReader(file: GridFile, level: number, kernels: GridKernels) {
  const { header, index } = file;
  const places = new Map(Array.from(index.keys, (key, i) => [key, i]));
  const columns = tilesAtLevel(header.frame.cols, level);
  return (x: number, y: number): Float32Array => {
    const values = new Float32Array(CELLS).fill(NaN);
    const place = places.get(tileKey(PLANE.value, level, y * columns + x));
    if (place === undefined) return values;
    const [base = 0, shift = 0] = [index.bases[place], index.shifts[place]];
    file.tile(place, kernels).forEach((q, i) => {
      if (q === header.noData) return;
      if (header.layer === 'elevation') values[i] = (base + q * 2 ** shift) / 100;
      else values[i] = header.layer === 'landcover' ? q : q / 4;
    });
    return values;
  };
}

/** The whole tiles of `frame` that meet `box`: first column and row, and one past the last; null for none. */
function tilesIn(frame: GridFrame, level: number, box: MetreBox) {
  const tileM = (frame.cellMm * 2 ** level * GRID_TILE_CELLS) / 1000;
  const [cols, rows] = nativeSides(frame, level);
  const [west, south, east, north] = box;
  const place = (at: number, originMm: number): number => (at - originMm / 1000) / tileM;
  const x0 = Math.max(0, Math.floor(place(west, frame.originEastingMm)));
  const y0 = Math.max(0, Math.floor(place(south, frame.originNorthingMm)));
  const x1 = Math.min(
    Math.ceil(cols / GRID_TILE_CELLS),
    Math.ceil(place(east, frame.originEastingMm)),
  );
  const y1 = Math.min(
    Math.ceil(rows / GRID_TILE_CELLS),
    Math.ceil(place(north, frame.originNorthingMm)),
  );
  return x0 < x1 && y0 < y1 ? { x0, y0, x1, y1 } : null;
}

/**
 * Writes the cells of `source` that lie in `box` as the GeoTIFF `path`. `codeOf` gives another code for one
 * of the land cover; without it every code stays.
 *
 * @returns The box around the cells that have a value, in metres of the zone of the pack; null for none.
 */
export async function gridRaster(
  source: GridSource,
  box: MetreBox,
  path: string,
  { runner, workDir, kernels }: { runner: GdalRunner; workDir: string; kernels: GridKernels },
  codeOf?: ReadonlyMap<number, number>,
): Promise<Result<MetreBox | null, UserError>> {
  const { level } = source;
  const raw = join(workDir, 'pack-heights.bin');
  const ground = GridFile.open(source.file);
  let above: GridFile | null = null;
  /** Columns and rows of the raster, from the south-west, that have a value. */
  const span = { col0: Infinity, row0: Infinity, col1: -Infinity, row1: -Infinity };
  let place: { west: number; south: number; east: number; north: number; cellM: number };
  const { frame } = ground.header;
  try {
    above = source.above === undefined ? null : GridFile.open(source.above);
    const tiles = tilesIn(frame, level, box);
    if (tiles === null) return ok(null);
    const { x0, y0, x1, y1 } = tiles;
    const [cols, rows] = nativeSides(frame, level);
    const [col0, row0] = [x0 * GRID_TILE_CELLS, y0 * GRID_TILE_CELLS];
    const width = Math.min(cols, x1 * GRID_TILE_CELLS) - col0;
    const height = Math.min(rows, y1 * GRID_TILE_CELLS) - row0;
    const cellM = (frame.cellMm * 2 ** level) / 1000;
    const west = frame.originEastingMm / 1000 + col0 * cellM;
    const south = frame.originNorthingMm / 1000 + row0 * cellM;
    place = { west, south, east: west + width * cellM, north: south + height * cellM, cellM };
    const read = tileReader(ground, level, kernels);
    const readAbove = above && tileReader(above, level, kernels);
    const out = openSync(raw, 'w');
    try {
      // The file begins at its north edge.
      for (let y = y1 - 1; y >= y0; y -= 1) {
        const high = Math.min(GRID_TILE_CELLS, height - (y - y0) * GRID_TILE_CELLS);
        const strip = new Float32Array(width * high).fill(NO_DATA);
        for (let x = x0; x < x1; x += 1) {
          const values = read(x, y);
          const more = readAbove?.(x, y);
          const from = (x - x0) * GRID_TILE_CELLS;
          const wide = Math.min(GRID_TILE_CELLS, width - from);
          for (let row = 0; row < high; row += 1) {
            for (let col = 0; col < wide; col += 1) {
              const i = row * GRID_TILE_CELLS + col;
              const value = (values[i] ?? NaN) + (more?.[i] ?? (more === undefined ? 0 : NaN));
              if (Number.isNaN(value)) continue;
              const [c, r] = [from + col, (y - y0) * GRID_TILE_CELLS + row];
              if (c < span.col0) span.col0 = c;
              if (c > span.col1) span.col1 = c;
              if (r < span.row0) span.row0 = r;
              if (r > span.row1) span.row1 = r;
              strip[(high - 1 - row) * width + from + col] = codeOf?.get(value) ?? value;
            }
          }
        }
        const bytes = new Uint8Array(strip.buffer);
        for (let done = 0; done < bytes.length;) done += writeSync(out, bytes, done);
      }
    } finally {
      closeSync(out);
    }
    const head = ['ENVI', `samples = ${String(width)}`, `lines = ${String(height)}`];
    writeFileSync(
      `${raw.slice(0, -'.bin'.length)}.hdr`,
      [...head, 'bands = 1', 'data type = 4', 'interleave = bsq', 'byte order = 0', ''].join('\n'),
    );
  } finally {
    ground.close();
    above?.close();
  }
  if (span.col1 < span.col0) return ok(null);
  const { west, south, east, north, cellM } = place;
  const made = await runner.run('gdal', [
    ...['raster', 'pipeline', '--quiet', '!', 'read', raw],
    ...['!', 'edit', '--crs', utmEpsg(frame), '--bbox', [west, south, east, north].join(',')],
    ...['--nodata', String(NO_DATA)],
    ...[
      '!',
      'write',
      '--overwrite',
      '--of',
      'GTiff',
      '--co',
      'TILED=YES',
      '--co',
      'COMPRESS=DEFLATE',
    ],
    ...['--co', 'PREDICTOR=3', '--co', 'BIGTIFF=IF_SAFER', path],
  ]);
  rmSync(raw, { force: true });
  if (!made.ok) return made;
  return ok([
    west + span.col0 * cellM,
    south + span.row0 * cellM,
    west + (span.col1 + 1) * cellM,
    south + (span.row1 + 1) * cellM,
  ]);
}
