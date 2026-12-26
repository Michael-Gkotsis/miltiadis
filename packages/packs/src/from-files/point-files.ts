/**
 * Laser points among a planner's files: a first look at a file (M18 plan, T04 and T05).
 *
 * @remarks
 * Owns: the size of the cells, whether the ground is marked and how sure the heights are, all by samples from a
 * file that may hold billions of points, and the small picture of the ground.
 * Does not own: reading records (`../point-cloud/las.ts`), the rasters of a build (`point-rasters.ts`) or the
 * estimate of the ground (`../point-cloud/ground-filter.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * UNITS: coordinates and heights are in those of the file until `heightsInMetres`.
 */
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { DataError, err, ok, UserError, type Result } from '@miltiadis/domain';
import { MOST_RECORDS, openDecoders } from '../decoders.ts';
import {
  leftOutErrorMm,
  rasterOfTriangles,
  type TriangleOptions,
  type TriangleRaster,
  type Vertices,
} from '../from-shapes/triangles.ts';
import { VertexWriter } from '../from-shapes/vertices.ts';
import { NO_DATA } from '../grid/raw-raster.ts';
import { withFile } from '../open-file.ts';
import type { BuildContext } from '../pipeline.ts';
import {
  cellsIn,
  isEarth,
  isMarked,
  LowestPoints,
  transformOf,
  type Bounds,
  type Cells,
} from '../point-cloud/cells.ts';
import { Coverage } from '../point-cloud/coverage.ts';
import { openLas, pointsOf, type Las, type PointRun } from '../point-cloud/las.ts';
import { lasCopyOf, type PointFormat } from '../point-cloud/other-points.ts';
import { positionOf, writeFrame } from './frames.ts';
import { unitsOf, type Units } from './file-facts.ts';
import type { HeightsFile, UnusableReason } from './inspect.ts';
import type { FileAnswer, PlannerFile } from './planner-files.ts';
import { GROUND_REACH_M, rasterFile } from './point-rasters.ts';
import { systemOf } from './point-system.ts';

export { isLas } from '../point-cloud/las.ts';

/** Points that are looked at in a file, at this many places spread over it. */
const SAMPLE = { points: 2_000_000, places: 100 } as const;
/** Points in each of the blocks in which the error is measured: a file must be looked at in seconds. */
const ERROR_POINTS = 25_000;
/** The least share of ground among the points of a file that somebody sorted. */
const LEAST_GROUND = 0.005;
/** The smallest cell, in the units of the file: laser heights are not surer than that. */
const LEAST_CELL = 0.1;
/** The error of an estimated ground that is stated at least, in millimetres; measured in ADR-0096. */
const ESTIMATE_ERROR_MM = 500;
/**
 * The same of a ground that somebody marked. The points left out only say how well the ones beside them give a
 * height; how well the flight was measured, and the filled ground under houses, they do not show (ADR-0096).
 */
const MARKED_ERROR_MM = 100;

/** No ground lies higher or lower. */
const [LEAST_HEIGHT_M, MOST_HEIGHT_M] = [-1000, 9000];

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
  readonly units: Units;
  /** Nobody marked the ground: it is an estimate (`../point-cloud/ground-filter.ts`). */
  readonly isEstimate: boolean;
  /** All points of the file. */
  readonly count: number;
  /** The LAS or LAZ file to read them from: the planner's own, or a copy of points in another format. */
  readonly las: string;
}

/** What a look at a file found. */
export interface PointsFound {
  readonly file: PlannerFile;
  readonly points: PointFacts;
  readonly minZ: number;
  readonly maxZ: number;
}

/** The part of the golden section after the point: its multiples never fall into step with anything. */
const GOLDEN = 0.618_033_988_75;

/**
 * The first record of the sample number `place` of a file with `count` points: each somewhere else in its own
 * part of the file. At even distances they could meet every stripe of a flight in the same spot.
 */
export function sampleStart(place: number, count: number): number {
  const part = count / SAMPLE.places;
  return Math.floor(place * part + ((place * GOLDEN) % 1) * Math.max(0, part - MOST_RECORDS));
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
    for (let place = 0; isWhole || place < SAMPLE.places; place += 1) {
      // A file without a list of its parts is read from the start.
      if (!isWhole) reader.seek(sampleStart(place, las.count));
      const run = reader.next();
      if (run === null) return;
      each(run);
    }
  });
}

/** Where points lie, in the units of their file. */
interface PointBox {
  readonly bounds: Bounds;
  readonly minZ: number;
  readonly maxZ: number;
}

/** The box of the points: as the header states it, or of a small file by its points, since headers can be wrong. */
async function boxOfPoints(
  path: string,
  las: Las,
  decodersFile: string | undefined,
): Promise<PointBox> {
  const [low, high] = [[...las.min], [...las.max]];
  if (las.count <= SAMPLE.points) {
    low.fill(Infinity);
    high.fill(-Infinity);
    await sample(path, las, decodersFile, (run) => {
      for (let i = 0; i < run.count; i += 1) {
        if (run.classOf(i) < 0) continue;
        for (const axis of [0, 1, 2] as const) {
          const value = run.coordinate(i, axis);
          low[axis] = Math.min(low[axis] ?? value, value);
          high[axis] = Math.max(high[axis] ?? value, value);
        }
      }
    });
  }
  const [west = 0, south = 0, minZ = 0] = low;
  const [east = 0, north = 0, maxZ = 0] = high;
  return { bounds: [west, south, east, north], minZ, maxZ };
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
  format: PointFormat | 'las' = 'las',
): Promise<PointsFound | UnusableReason> {
  const copy = format === 'las' ? file : await lasCopyOf(file.path, format, workDir);
  if (typeof copy === 'string') return copy;
  const las = await withFile(copy.path, openLas);
  if (las === null) return 'unreadable';
  if (las.count === 0) return 'empty';
  let box: PointBox;
  try {
    box = await boxOfPoints(copy.path, las, decodersFile);
  } catch (error) {
    if (error instanceof DataError) return 'unreadable';
    throw error;
  }
  const { bounds, minZ, maxZ } = box;
  const [west, south, east, north] = bounds;
  const isSmall = Math.max(...bounds.map(Math.abs)) <= 360;
  // Degrees are no lengths: nothing can be measured between such points.
  if (isSmall) return 'no-position';
  if (west >= east || south >= north) return 'unreadable';
  const frameWith = (cells: Cells, crs: string | null) =>
    writeFrame(
      file.path,
      { size: [cells.cols, cells.rows], type: 'Float32', bands: 1, noData: NO_DATA },
      { crs, transform: transformOf(cells) },
      ...([answer, runner, workDir] as const),
    );
  // The size of a cell follows from the points, which are looked at with the units of the system.
  const stated = await systemOf(las, runner, workDir);
  const first = await frameWith(cellsIn(bounds, Math.max(east - west, north - south)), stated);
  if (typeof first === 'string') return first;
  const crs = (await positionOf(first.path, runner, 'VRT'))?.crs ?? null;
  if (crs === null) return 'no-system';
  const units = unitsOf(crs);
  // Lines of text without names may have their height in another column.
  if (minZ * units.up > MOST_HEIGHT_M || maxZ * units.up < LEAST_HEIGHT_M) return 'unreadable';

  let found: SampledGround;
  try {
    found = await groundInSample(copy.path, las, { bounds, units, decodersFile, workDir });
  } catch (error) {
    if (error instanceof DataError) return 'unreadable';
    throw error;
  }
  const { count, share, covered, isEstimate, isOutside, path } = found;
  // Points beside the box of the header would be left out without a word.
  if (isOutside) return 'unreadable';
  if (count < 3) return 'empty';
  const area = (east - west) * (north - south) * covered;
  const cell = cellFor(Math.sqrt(area / (las.count * share)));
  const cells = cellsIn(bounds, cell);
  const facts = { count, box: bounds, minM: minZ, maxM: maxZ, spacingM: cell, isLines: false };
  const own: Vertices = { path, facts };
  const frame = await frameWith(cells, crs);
  if (typeof frame === 'string') return frame;
  const measured = await leftOutErrorMm([own], rasterIn(cells, crs), runner, workDir, {
    blockPoints: ERROR_POINTS,
  });
  const between = measured.ok && measured.value !== null ? measured.value * units.up : null;
  const least = isEstimate ? ESTIMATE_ERROR_MM : MARKED_ERROR_MM;
  return {
    file: { ...file, path: frame.path, ownPath: file.path, packed: 'points' },
    points: {
      ...{ cell, sample: own, bounds, units, isEstimate, count: las.count, las: copy.path },
      errorMm: isEstimate || between !== null ? Math.ceil(Math.max(least, between ?? 0)) : null,
    },
    ...{ minZ, maxZ },
  };
}

/** The ground among a sample of points. */
interface SampledGround {
  readonly path: string;
  readonly count: number;
  /** The part of the points that are ground, and the part of the box in which points lie. */
  readonly share: number;
  readonly covered: number;
  readonly isEstimate: boolean;
  /** A point lies beside the box that the header states. */
  readonly isOutside: boolean;
}

/** Writes the ground points of a sample: as their maker marked them, or as they are estimated. */
async function groundInSample(
  file: string,
  las: Las,
  {
    bounds,
    units,
    decodersFile,
    workDir,
  }: {
    readonly bounds: Bounds;
    readonly units: Units;
    readonly decodersFile: string | undefined;
    readonly workDir: string;
  },
): Promise<SampledGround> {
  const [west, south, east, north] = bounds;
  const cover = new Coverage(bounds, las.count);
  let [seen, marked, isOutside] = [0, 0, false];
  const spare = 1 / units.across;
  const holds = (x: number, y: number): boolean =>
    x > west - spare && x < east + spare && y > south - spare && y < north + spare;
  await sample(file, las, decodersFile, (run) => {
    cover.add(run);
    seen += run.count;
    for (let i = 0; i < run.count; i += 1) {
      if (isEarth(run, i)) marked += 1;
      if (run.classOf(i) >= 0 && !holds(run.coordinate(i, 0), run.coordinate(i, 1)))
        isOutside = true;
    }
  });
  const covered = cover.share;
  const isEstimate = marked < seen * LEAST_GROUND;
  if (isOutside) return { path: '', count: 0, share: 0, covered, isEstimate, isOutside };
  let isGround = isMarked;
  if (isEstimate) {
    // Cells wide enough to hold a few points each, so that the lowest of them is likely on the ground.
    const area = (east - west) * (north - south) * covered * units.across ** 2;
    const lowest = new LowestPoints(bounds, units, Math.max(1, 2 * Math.sqrt(area / seen)));
    await sample(file, las, decodersFile, (run) => {
      lowest.add(run);
    });
    isGround = lowest.ground();
  }
  const path = join(workDir, `points-${randomUUID().slice(0, 8)}.bin`);
  const writer = new VertexWriter(path);
  let count = 0;
  try {
    await sample(file, las, decodersFile, (run) => {
      for (let i = 0; i < run.count; i += 1) {
        if (!isGround(run, i)) continue;
        count += 1;
        writer.add(run.coordinate(i, 0), run.coordinate(i, 1), run.coordinate(i, 2), count);
      }
    });
  } finally {
    writer.close();
  }
  return { path, count, share: count / Math.max(1, seen), covered, isEstimate, isOutside };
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
  if (path.value === null) {
    const message = 'the points give no height';
    return err(new DataError('pack.input-invalid', { field: 'elevation' }, { message }));
  }
  return ok(rasterFile(first, path.value, Math.round((first.cellMm * cell) / points.cell)));
}
