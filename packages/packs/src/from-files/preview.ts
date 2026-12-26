/**
 * A small shaded picture of the heights of a planner's files, on which they choose the area of a pack.
 *
 * @remarks
 * Owns: `previewHeights`, the reading of the heights at the size of the picture and their shading.
 * Does not own: the picture of the terrain in a finished pack (the map style shades it) or the choice.
 * Runs in: Node 24 and 26, and an Electron utility process.
 */
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { ok, type DataError, type Result, type UserError } from '@miltiadis/domain';
import type { BuildContext } from '../pipeline.ts';
import { coarsestFirst } from './gather-rasters.ts';
import { readableHeights } from './height-shapes.ts';
import type { Box, HeightsFile } from './inspect.ts';

/** Pixels in rows from the north, 4 bytes each: red, green, blue and alpha. */
export interface Preview {
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8Array<ArrayBuffer>;
}

/** Stands for ground without heights, far below any real one. */
const NOTHING = -32_768;

const METRES_PER_DEGREE = 111_320;

/** Points of contour lines that give the picture: more would not show at its size. */
const MOST_POINTS = 100_000;

/** The colour of flat ground: the paper of the map. */
const PAPER = [216, 212, 194] as const;

/** Files after each other that have the same unit, so that one call reads them. */
function runsOf(files: readonly HeightsFile[]): HeightsFile[][] {
  const runs: HeightsFile[][] = [];
  for (const file of coarsestFirst(files)) {
    const last = runs.at(-1);
    if (last?.[0]?.toMetres === file.toMetres) last.push(file);
    else runs.push([file]);
  }
  return runs;
}

/** Light from the north-west over `heights`, on cells of `cellX` by `cellY` metres. */
function shade(
  heights: Float32Array,
  [width, height]: readonly [number, number],
  [cellX, cellY]: readonly [number, number],
): Uint8Array<ArrayBuffer> {
  const rgba = new Uint8Array(width * height * 4);
  // Relief is raised until it can be seen at this size: about a hundredth of the width of a cell.
  const lift = Math.max(1, Math.sqrt(cellX / 30));
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const here = heights[y * width + x] ?? NOTHING;
      if (here <= NOTHING) continue;
      const at = (column: number, row: number): number => {
        const inside = column >= 0 && column < width && row >= 0 && row < height;
        const value = inside ? (heights[row * width + column] ?? NOTHING) : NOTHING;
        return value <= NOTHING ? here : value;
      };
      const east = ((at(x + 1, y) - at(x - 1, y)) / (2 * cellX)) * lift;
      const south = ((at(x, y + 1) - at(x, y - 1)) / (2 * cellY)) * lift;
      const light = (0.7 + 0.5 * (east + south)) / Math.sqrt(1 + east * east + south * south);
      const tone = Math.min(1.12, Math.max(0.45, 0.3 + light));
      const start = (y * width + x) * 4;
      for (const [i, colour] of PAPER.entries()) rgba[start + i] = Math.min(255, colour * tone);
      rgba[start + 3] = 255;
    }
  }
  return rgba;
}

/**
 * The heights of `files` in `box`, shaded, `width` pixels wide and as high as the box is on the ground.
 * Where no file has heights the picture is clear.
 */
export async function previewHeights(
  files: readonly HeightsFile[],
  box: Box,
  width: number,
  context: Pick<BuildContext, 'runner' | 'workDir'>,
): Promise<Result<Preview, UserError | DataError>> {
  const { runner, workDir } = context;
  const [west, south, east, north] = box;
  const narrowing = Math.cos((((south + north) / 2) * Math.PI) / 180);
  const cellX = ((east - west) * METRES_PER_DEGREE * narrowing) / width;
  const height = Math.min(
    4 * width,
    Math.max(1, Math.round(((north - south) * METRES_PER_DEGREE) / cellX)),
  );
  const cellY = ((north - south) * METRES_PER_DEGREE) / height;
  const detail = { leastCellMm: Math.max(1, Math.round(cellX * 1000)), mostPoints: MOST_POINTS };
  const readable = await readableHeights(files, box, detail, context);
  if (!readable.ok) return readable;
  const rasters = readable.value.map(({ raster }) => raster);
  const heights = new Float32Array(width * height).fill(NOTHING);
  const raw = join(workDir, 'preview.bin');
  for (const run of runsOf(rasters)) {
    const read = await runner.run('gdalwarp', [
      ...['-q', '-overwrite', '-of', 'ENVI', '-ot', 'Float32', '-r', 'near'],
      ...['-t_srs', 'EPSG:4326', '-te_srs', 'EPSG:4326', '-te', ...box.map(String)],
      ...['-ts', String(width), String(height), '-dstnodata', String(NOTHING)],
      ...run.map(({ path }) => path),
      raw,
    ]);
    if (!read.ok) return read;
    const bytes = readFileSync(raw);
    for (const name of ['preview.bin', 'preview.hdr', 'preview.bin.aux.xml']) {
      rmSync(join(workDir, name), { force: true });
    }
    const toMetres = run[0]?.toMetres ?? 1;
    for (let i = 0; i < heights.length; i += 1) {
      const value = bytes.readFloatLE(i * 4);
      if (value > NOTHING) heights[i] = value * toMetres;
    }
  }
  const rgba = shade(heights, [width, height], [cellX, cellY]);
  return ok({ width, height, rgba });
}
