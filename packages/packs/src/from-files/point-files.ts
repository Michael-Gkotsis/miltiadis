/**
 * Laser points among a planner's files: a first look at a file whose points somebody sorted into classes
 * (M18 plan, T04).
 *
 * @remarks
 * Owns: the coordinate system, the size of the cells, how sure the heights are, all by samples from a file that
 * may hold billions of points, and the small picture of the ground.
 * Does not own: reading records (`../point-cloud/las.ts`), the rasters of a build (`point-rasters.ts`) or a
 * filter for points that nobody sorted.
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * UNITS: coordinates and heights are in those of the file until `heightsInMetres`.
 */
import { writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { DataError, err, ok, UserError, type Result } from '@miltiadis/domain';
import { openDecoders } from '../decoders.ts';
import {
  leftOutErrorMm,
  rasterOfTriangles,
  type TriangleOptions,
  type TriangleRaster,
  type Vertices,
} from '../from-shapes/triangles.ts';
import { VertexWriter } from '../from-shapes/vertices.ts';
import type { GdalRunner } from '../gdal/runner.ts';
import { NO_DATA } from '../grid/raw-raster.ts';
import { withFile } from '../open-file.ts';
import type { BuildContext } from '../pipeline.ts';
import {
  cellsIn,
  Cover,
  GROUND,
  transformOf,
  type Bounds,
  type Cells,
} from '../point-cloud/cells.ts';
import { openLas, pointsOf, type Las, type PointRun } from '../point-cloud/las.ts';
import { positionOf, writeFrame, type Position } from './frames.ts';
import type { HeightsFile, UnusableReason } from './inspect.ts';
import type { FileAnswer, PlannerFile } from './planner-files.ts';
import { GROUND_REACH_M, rasterFile } from './point-rasters.ts';

export { isLas } from '../point-cloud/las.ts';

/** Points that are looked at in a file, at this many places spread over it. */
const SAMPLE = { points: 2_000_000, places: 100 } as const;
/** Points in each of the blocks in which the error is measured: a file must be looked at in seconds. */
const ERROR_POINTS = 25_000;
/** The least share of ground among the points of a file that somebody sorted. */
const LEAST_GROUND = 0.005;
/** Squares along each side of the box, by which the ground that the points cover is counted. */
const COVER_SQUARES = 64;
/** The smallest cell, in the units of the file: laser heights are not surer than that. */
const LEAST_CELL = 0.1;
/** What a build needs to know of a file with laser points. */
export interface PointFacts {
  /** The side of a cell in the units of the file, the usual distance between ground points. */
  readonly cell: number;
  /** A part of the ground points, for the small picture. */
  readonly sample: Vertices;
  /** Root-mean-square error of the ground between its points in millimetres; null when there are too few. */
  readonly errorMm: number | null;
  /** West, south, east and north in the units of the file. */
  readonly bounds: Bounds;
}

/** What a look at a file found. */
export interface PointsFound {
  readonly file: PlannerFile;
  readonly points: PointFacts;
  readonly minZ: number;
  readonly maxZ: number;
}

/** The tags of a GeoTIFF as a TIFF of one pixel, which GDAL reads the coordinate system from. */
function tiffOf(tags: ReadonlyMap<number, Buffer>): Buffer {
  const long = 4;
  const short = 3;
  const own: [tag: number, type: number, count: number, value: Buffer | number][] = [
    ...[256, 257, 258, 259, 277, 278, 279].map((tag): [number, number, number, number] => [
      ...([tag, short, 1] as const),
      tag === 258 ? 8 : 1,
    ]),
    [262, short, 1, 1],
    [273, long, 1, 8],
  ];
  for (const [tag, bytes] of tags) {
    // 34735 holds numbers of 2 bytes, 34736 of 8, 34737 text.
    const [type, size] = tag === 34_735 ? [short, 2] : tag === 34_736 ? [12, 8] : [2, 1];
    own.push([tag, type, Math.floor(bytes.length / size), bytes]);
  }
  own.sort(([a], [b]) => a - b);
  const head = Buffer.alloc(10 + 2 + own.length * 12 + 4);
  head.write('II*\0', 'latin1');
  // The one pixel lies at byte 8, the list of tags after it.
  head.writeUInt32LE(10, 4);
  head.writeUInt16LE(own.length, 10);
  const values: Buffer[] = [];
  let end = head.length;
  for (const [i, [tag, type, count, value]] of own.entries()) {
    const at = 12 + i * 12;
    head.writeUInt16LE(tag, at);
    head.writeUInt16LE(type, at + 2);
    head.writeUInt32LE(count, at + 4);
    if (typeof value === 'number') head.writeUInt32LE(value, at + 8);
    else if (value.length <= 4) value.copy(head, at + 8);
    else {
      head.writeUInt32LE(end, at + 8);
      values.push(value);
      end += value.length;
    }
  }
  return Buffer.concat([head, ...values]);
}

/** The start of a coordinate system as text. Anything else could name a file or an address to GDAL. */
const IS_WKT =
  /^(?:COMPD_CS|PROJCS|GEOGCS|COMPOUNDCRS|PROJCRS|PROJECTEDCRS|GEOGCRS|BOUNDCRS)\s*[[(]/;

/** The coordinate system that a file with points states; null when it states none. */
async function systemOf(las: Las, runner: GdalRunner, workDir: string): Promise<string | null> {
  if (las.wkt !== null && IS_WKT.test(las.wkt)) return las.wkt;
  if (las.geoTags.size === 0) return null;
  const path = join(workDir, `${randomUUID().slice(0, 8)}.tif`);
  writeFileSync(path, tiffOf(las.geoTags));
  return (await positionOf(path, runner, 'GTiff'))?.crs ?? null;
}

/** Calls `each` with runs of points spread over the whole file, or with all points of a small one. */
async function sample(
  path: string,
  las: Las,
  decodersFile: string | undefined,
  each: (run: PointRun) => void,
): Promise<void> {
  const decoders = await openDecoders(decodersFile);
  await withFile(path, (bytes) => {
    const reader = pointsOf(bytes, las, decoders);
    const isWhole = las.count <= SAMPLE.points;
    let left = SAMPLE.points;
    for (let place = 0; left > 0; place += 1) {
      const isAway = !isWhole && place < SAMPLE.places;
      // A file without a list of its parts is read from the start.
      if (isAway) reader.seek(Math.floor((place / SAMPLE.places) * las.count));
      const run = !isWhole && !isAway ? null : reader.next();
      if (run === null) return;
      left -= run.count;
      each(run);
    }
  });
}

/** The usual side of a cell for points that lie `distance` apart. */
const cellFor = (distance: number): number => Math.max(LEAST_CELL, Number(distance.toPrecision(2)));

/**
 * Looks at the file of points without reading all of it.
 *
 * @returns What is known, with a frame that GDAL can look at; or why the file cannot be used.
 */
export async function lookAtPoints(
  file: PlannerFile,
  answer: FileAnswer,
  { runner, workDir, decodersFile }: Pick<BuildContext, 'runner' | 'workDir' | 'decodersFile'>,
): Promise<PointsFound | UnusableReason> {
  const las = await withFile(file.path, openLas);
  if (las === null) return 'unreadable';
  if (las.count === 0) return 'empty';
  const [[west, south, minZ], [east, north, maxZ]] = [las.min, las.max];
  const bounds = [west, south, east, north] as const;
  const isSmall = Math.max(...bounds.map(Math.abs)) <= 360;
  // Degrees are no lengths: nothing can be measured between such points.
  if (isSmall || west >= east || south >= north) return 'unreadable';
  const position: Position = {
    crs: await systemOf(las, runner, workDir),
    transform: [0, 1, 0, 0, 0, 1],
  };

  const squares = [(east - west) / COVER_SQUARES, (north - south) / COVER_SQUARES] as const;
  const cover = new Cover(bounds, squares);
  let [seen, ground] = [0, 0];
  const path = join(workDir, `points-${randomUUID().slice(0, 8)}.bin`);
  const writer = new VertexWriter(path);
  try {
    await sample(file.path, las, decodersFile, (run) => {
      for (let i = 0; i < run.count; i += 1) {
        const [x, y] = [run.coordinate(i, 0), run.coordinate(i, 1)];
        seen += 1;
        cover.add(x, y);
        if (!GROUND.has(run.classOf(i))) continue;
        ground += 1;
        writer.add(x, y, run.coordinate(i, 2), ground);
      }
    });
  } catch (error) {
    if (error instanceof DataError) return 'unreadable';
    throw error;
  } finally {
    writer.close();
  }
  if (ground < 3 || ground < seen * LEAST_GROUND) return 'unsorted-points';
  const area = (east - west) * (north - south) * cover.share;
  const cell = cellFor(Math.sqrt(area / (las.count * (ground / seen))));
  const cells = cellsIn(bounds, cell);
  const facts = { count: ground, box: bounds, minM: minZ, maxM: maxZ, spacingM: cell };
  const own: Vertices = { path, facts: { ...facts, isLines: false } };

  const frame = await writeFrame(
    file.path,
    { size: [cells.cols, cells.rows], type: 'Float32', bands: 1, noData: NO_DATA },
    { ...position, transform: transformOf(cells) },
    answer,
    runner,
    workDir,
  );
  if (typeof frame === 'string') return frame;
  const placed = await positionOf(frame.path, runner, 'VRT');
  if (placed?.crs === undefined || placed.crs === null) return 'no-system';
  const error = await leftOutErrorMm([own], rasterIn(cells, placed.crs), runner, workDir, {
    blockPoints: ERROR_POINTS,
  });
  return {
    file: { ...file, path: frame.path, ownPath: file.path, packed: 'points' },
    points: { cell, sample: own, errorMm: error.ok ? error.value : null, bounds },
    ...{ minZ, maxZ },
  };
}

const rasterIn = ({ cell, col0, row0, cols, rows }: Cells, crs: string): TriangleRaster => ({
  ...{ crs, cellM: cell, west: col0 * cell, south: row0 * cell },
  ...{ cols, rows },
});

/** The ground of the samples of `files`, for a small picture with cells of `leastCellMm`. */
export async function sampledGround(
  files: readonly HeightsFile[],
  leastCellMm: number,
  options: TriangleOptions,
  { runner, workDir }: Pick<BuildContext, 'runner' | 'workDir'>,
): Promise<Result<HeightsFile, UserError | DataError>> {
  const [first] = files;
  const all = files.flatMap(({ points }) => (points === undefined ? [] : [points]));
  const [points] = all;
  const position = first && (await positionOf(first.path, runner, 'VRT'));
  if (first === undefined || points === undefined || typeof position?.crs !== 'string') {
    const message = 'the points cannot be placed';
    return err(new DataError('pack.input-invalid', { field: 'elevation' }, { message }));
  }
  const cell = Math.max(points.cell, (leastCellMm * points.cell) / first.cellMm);
  const edges = ([0, 1, 2, 3] as const).map((edge) => all.map(({ bounds }) => bounds[edge]));
  const [wests = [], souths = [], easts = [], norths = []] = edges;
  const box = [
    ...[Math.min(...wests), Math.min(...souths)],
    ...[Math.max(...easts), Math.max(...norths)],
  ] as [number, number, number, number];
  const raster = rasterIn(cellsIn(box, cell), position.crs);
  const samples = all.map(({ sample: own }) => own);
  const reachM = Math.max(GROUND_REACH_M, 4 * cell);
  const path = await rasterOfTriangles(samples, raster, runner, workDir, { ...options, reachM });
  if (!path.ok) return path;
  return ok(rasterFile(first, path.value, Math.round((first.cellMm * cell) / points.cell)));
}
