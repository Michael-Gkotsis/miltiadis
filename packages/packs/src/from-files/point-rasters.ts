/**
 * The rasters of heights that a build reads in the place of files with laser points: the ground, and
 * the surface with what stands on it (M18 plan, T04 and T05).
 *
 * @remarks
 * Owns: the part of each file that an area needs, the passes over a large file, and the gaps.
 * Does not own: the look at a file before (`point-files.ts`) or the height of one cell (`../point-cloud/cells.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * Under a house or a wood no point reaches the ground: it goes on from the heights around the gap. Where no
 * point of any kind lies, as beyond the flight, there is no ground either.
 *
 * UNITS: coordinates and heights are in those of the files until `heightsInMetres`.
 */
import { closeSync, openSync, readSync, writeSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { setImmediate as afterMessages } from 'node:timers/promises';
import { DataError, err, ok, UserError, type Result } from '@miltiadis/domain';
import { openDecoders } from '../decoders.ts';
import { NO_DATA } from '../grid/raw-raster.ts';
import { withFile } from '../open-file.ts';
import type { BuildContext } from '../pipeline.ts';
import {
  AROUND,
  CellSums,
  cellsIn,
  Cover,
  isMarked,
  LowestPoints,
  transformOf,
  type Bounds,
  type Cells,
} from '../point-cloud/cells.ts';
import { openLas, pointsOf, type PointRun } from '../point-cloud/las.ts';
import { plainOf, positionOf, writeValueFrame, type FrameCells, type Position } from './frames.ts';
import type { Box, HeightsFile } from './inspect.ts';
import type { PointFacts } from './point-files.ts';

type Context = Pick<BuildContext, 'runner' | 'workDir' | 'decodersFile' | 'signal'>;

/** Cells that are worked out in one pass over a file; each takes 18 bytes of memory. */
const PASS_CELLS = 16_000_000;
/** How far the ground goes on without a point of its own, in metres: under a hall or a wood. */
export const GROUND_REACH_M = 100;
/** Side of the squares in which any point has to lie for ground to be claimed: metres, or cells if more. */
const COVER = { sideM: 25, cells: 4 } as const;
/** Runs of points between two looks for a stop. */
const RUNS_AT_ONCE = 50;
/** Gaps in the surface that are filled, in cells. */
const GAP_CELLS = 4;
/** Times that the filled ground is smoothed: without it, ridges stand where the fillings of two sides meet. */
const SMOOTHING = 60;

/** The part of the file's own box that `area` takes, with some spare; null when it lies beside. */
function boundsIn(
  { bounds: [west, south, east, north] }: PointFacts,
  corners: HeightsFile['corners'],
  area: Box,
): Bounds | null {
  const [first, below, , right] = corners ?? [];
  if (first === undefined || below === undefined || right === undefined) return null;
  // Along the upper edge and down the left one; a map is near enough to straight for this.
  const [ax, ay] = [right[0] - first[0], right[1] - first[1]];
  const [bx, by] = [below[0] - first[0], below[1] - first[1]];
  const size = ax * by - ay * bx;
  const [us, vs] = [[] as number[], [] as number[]];
  for (const lon of [area[0], area[2]]) {
    for (const lat of [area[1], area[3]]) {
      const [dx, dy] = [lon - first[0], lat - first[1]];
      us.push((dx * by - dy * bx) / size);
      vs.push((ax * dy - ay * dx) / size);
    }
  }
  const spare = 0.02;
  const cut = (values: readonly number[]): [number, number] => [
    Math.max(0, Math.min(...values) - spare),
    Math.min(1, Math.max(...values) + spare),
  ];
  const [[left, rightmost], [top, bottom]] = [cut(us), cut(vs)];
  if (left >= rightmost || top >= bottom) return null;
  const [width, height] = [east - west, north - south];
  return [
    west + left * width,
    north - bottom * height,
    west + rightmost * width,
    north - top * height,
  ];
}

/** The rasters that stand for files with laser points: heights of the ground, and of all that stands on it. */
export interface PointRasters {
  readonly ground: HeightsFile;
  readonly surface: HeightsFile;
}

/** The raster of heights at `path` that stands for `file`. */
export const rasterFile = (file: HeightsFile, path: string, cellMm: number): HeightsFile => {
  const { kind, shownName, crs, minM, maxM, box, verticalDatum, toMetres, isScaled, known } = file;
  const own = { kind, shownName, crs, minM, maxM, box, verticalDatum, toMetres, isScaled, known };
  return { ...own, path, cellMm };
};

/**
 * Reads the points of `files`, which have the same system and vertical reference, as far as they lie in
 * `area`, and makes the ground and the surface of them. Files beside each other make one raster.
 */
export async function rastersOfPoints(
  files: readonly HeightsFile[],
  area: Box,
  leastCellMm: number,
  context: Context,
): Promise<Result<PointRasters, UserError | DataError>> {
  const { runner } = context;
  const nothing = (): Result<never, DataError> => {
    const message = 'the points lie beside the area';
    return err(new DataError('pack.input-invalid', { field: 'elevation' }, { message }));
  };
  const parts = files.flatMap((file) => {
    const { points, corners } = file;
    const bounds = points === undefined ? null : boundsIn(points, corners, area);
    return points === undefined || bounds === null ? [] : [{ file, points, bounds }];
  });
  const [first] = parts;
  if (first === undefined) return nothing();
  const position = await positionOf(first.file.path, runner, 'VRT');
  const crs = position?.crs ?? null;
  if (crs === null) return nothing();
  const own = Math.min(...parts.map(({ points }) => points.cell));
  // The units of the file for each millimetre on the ground, by the cell that both know.
  const cell = Math.max(own, (leastCellMm * first.points.cell) / first.file.cellMm);
  const cellMm = Math.round((first.file.cellMm * cell) / first.points.cell);
  const [wests, souths, easts, norths] = ([0, 1, 2, 3] as const).map((edge) =>
    parts.map(({ bounds }) => bounds[edge]),
  ) as [number[], number[], number[], number[]];
  const all = [
    ...[Math.min(...wests), Math.min(...souths)],
    ...[Math.max(...easts), Math.max(...norths)],
  ] as [number, number, number, number];
  const cells = cellsIn(all, cell);

  const side = Math.max(COVER.sideM / first.points.units.across, COVER.cells * cell);
  const cover = new Cover(all, [side, side]);
  const grounds: string[] = [];
  const surfaces: string[] = [];
  try {
    for (const { file, bounds } of parts) {
      const read = await cellsOf(file, cellsIn(bounds, cell), crs, cover, context);
      if (read === null) return err(new UserError('pack.cancelled'));
      grounds.push(read.ground);
      surfaces.push(read.surface);
    }
  } catch (error) {
    if (error instanceof DataError) return err(error);
    throw error;
  }
  const reach = Math.ceil((GROUND_REACH_M * 1000) / cellMm);
  const filled = await filledRaster(grounds, reach, SMOOTHING, context);
  if (!filled.ok) return filled;
  const surface = await filledRaster(surfaces, GAP_CELLS, 0, context);
  if (!surface.ok) return surface;
  keepWithin(filled.value, cells, cover);
  return ok({
    ground: rasterFile(first.file, filled.value, cellMm),
    surface: rasterFile(first.file, surface.value, cellMm),
  });
}

/** Rasters that `workDir` holds as plain values with a frame. */
interface CellRasters {
  readonly ground: string;
  readonly surface: string;
}

const frameOf = ({ cols, rows }: Cells): FrameCells => ({
  ...{ size: [cols, rows], type: 'Float32', bands: 1, noData: NO_DATA },
});

/** Reads the points of `file` into `cells`; null when the build was stopped. */
async function cellsOf(
  file: HeightsFile,
  cells: Cells,
  crs: string,
  cover: Cover,
  { workDir, decodersFile, signal }: Context,
): Promise<CellRasters | null> {
  const { cols, rows, row0 } = cells;
  const own = join(workDir, `points-${randomUUID().slice(0, 8)}`);
  const [ground, surface] = [`${own}-ground.vrt`, `${own}-surface.vrt`];
  const outs = [ground, surface].map((path) => openSync(plainOf(path), 'w'));
  const [groundOut = 0, surfaceOut = 0] = outs;
  const passRows = Math.max(1, Math.floor(PASS_CELLS / cols));
  const line = new Float32Array(cols);
  const read = (each: (run: PointRun) => void): Promise<boolean> =>
    eachRun(file, decodersFile, signal, each);
  try {
    let isGround = isMarked;
    if (file.points?.isEstimate === true) {
      const lowest = new LowestPoints(file.points.bounds, file.points.units);
      if (
        !(await read((run) => {
          lowest.add(run);
        }))
      )
        return null;
      isGround = lowest.ground();
    }
    // From the north, as the rows of a raster lie.
    for (let end = rows; end > 0; end -= passRows) {
      const start = Math.max(0, end - passRows);
      // The rows beside the pass say how high its edge is.
      const from = Math.max(0, start - AROUND);
      const to = Math.min(rows, end + AROUND);
      const sums = new CellSums({ ...cells, row0: row0 + from, rows: to - from });
      if (
        !(await read((run) => {
          sums.add(run, cover, isGround);
        }))
      )
        return null;
      for (let row = end - 1 - from; row >= start - from; row -= 1) {
        for (let col = 0; col < cols; col += 1) line[col] = sums.groundAt(col, row);
        writeSync(groundOut, line);
        writeSync(surfaceOut, sums.highest.subarray(row * cols, (row + 1) * cols));
      }
    }
  } finally {
    for (const out of outs) closeSync(out);
  }
  const position: Position = { crs, transform: transformOf(cells) };
  for (const path of [ground, surface]) writeValueFrame(path, frameOf(cells), position);
  return { ground, surface };
}

/** Calls `each` with all points of `file`; false when the build was stopped. */
async function eachRun(
  file: HeightsFile,
  decodersFile: string | undefined,
  signal: AbortSignal | undefined,
  each: (run: PointRun) => void,
): Promise<boolean> {
  const decoders = await openDecoders(decodersFile);
  return withFile(file.points?.las ?? file.path, async (bytes) => {
    const las = openLas(bytes);
    if (las === null) throw new DataError('pack.input-invalid', { field: 'elevation' });
    const reader = pointsOf(bytes, las, decoders);
    for (let run = reader.next(), i = 1; run !== null; run = reader.next(), i += 1) {
      each(run);
      if (i % RUNS_AT_ONCE !== 0) continue;
      // Lets a stop come in.
      await afterMessages();
      if (signal?.aborted === true) return false;
    }
    return true;
  });
}

/** `parts` as one raster of plain values, with gaps filled from as far as `reach` cells and then smoothed. */
async function filledRaster(
  parts: readonly string[],
  reach: number,
  smoothing: number,
  { runner, workDir }: Context,
): Promise<Result<string, UserError>> {
  const own = join(workDir, `filled-${randomUUID().slice(0, 8)}`);
  let [whole = ''] = parts;
  if (parts.length > 1) {
    whole = `${own}.vrt`;
    const joined = await runner.run('gdal', ['raster', 'mosaic', '-q', ...parts, whole]);
    if (!joined.ok) return joined;
  }
  const filled = await runner.run('gdal', [
    ...['raster', 'fill-nodata', '-q', '--of', 'ENVI', '--max-distance', String(reach)],
    ...['--smoothing-iterations', String(smoothing)],
    ...[whole, `${own}.bin`],
  ]);
  return filled.ok ? ok(`${own}.bin`) : filled;
}

/** Takes the ground out of the raster at `path` where no point lies near: what the filling added there. */
function keepWithin(path: string, { cell, col0, row0, cols, rows }: Cells, cover: Cover): void {
  const file = openSync(path, 'r+');
  const line = new Float32Array(cols);
  try {
    for (let row = rows - 1; row >= 0; row -= 1) {
      const at = (rows - 1 - row) * line.byteLength;
      readSync(file, line, 0, line.byteLength, at);
      const y = (row0 + row + 0.5) * cell;
      for (let col = 0; col < cols; col += 1) {
        if (!cover.holds((col0 + col + 0.5) * cell, y)) line[col] = NO_DATA;
      }
      writeSync(file, line, 0, line.byteLength, at);
    }
  } finally {
    closeSync(file);
  }
}
