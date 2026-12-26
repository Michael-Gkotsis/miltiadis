/**
 * The estimated buildings and woods of the analysis grid: building outlines and a map of tree heights as
 * heights above ground (ADR-0094).
 *
 * @remarks
 * Owns: which height a building gets, which cells are building and which are wood, and the counts that the
 * manifest gives.
 * Does not own: measured surfaces, which come before every estimate, or the tiles of the grid (`grid.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * Outlines are drawn on cells of a quarter of the side of those of the grid. Two averages of that raster, one
 * with the empty cells and one without, give the share of a cell that is built on and the height there.
 *
 * DETERMINISM: outlines are drawn from the lowest to the highest, so the highest stays where they overlap.
 */
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { ok, type PackManifest, type Result } from '@miltiadis/domain';
import type { ObjectsConfig, PackBuildConfig } from '../config.ts';
import type { GdalRunner } from '../gdal/runner.ts';
import { NO_DATA } from '../grid/raw-raster.ts';
import type { PackError } from './validate.ts';

/** What the manifest says of the estimates. */
type EstimatedObjects = NonNullable<NonNullable<PackManifest['analysisGrid']>['objects']>;

/** The widest cell of a grid with estimates: a house is lost in wider ones. */
const OBJECT_CELL_MM = 4000;
/** The same for a large pack of the quality "smaller" (measured: "visible" is right 4 to 7 points less often). */
const LARGE_OBJECT_CELL_MM = 8000;
/** From this area on a pack is large: 50 by 50 km. */
const LARGE_M2 = 50_000 * 50_000;

/** Cells of the raster of outlines along the side of one of the grid, and the smallest that are worth it. */
const OUTLINE_CELLS_ACROSS = 4;
const OUTLINE_CELL_LEAST_M = 0.5;

/** The share of a cell that outlines cover, from which on it is a building. */
const BUILT_SHARE = 0.5;
/** What the two averages may be off, as 32-bit floats. */
const ROUNDING = 1e-6;
/** The mean height above which trees are a wood that hides, in metres. */
const WOOD_LEAST_M = 3;

/** The widest cell that a grid with estimated buildings and trees may have in a pack of this quality and size. */
export function objectCellMm(
  quality: PackBuildConfig['quality'],
  { widthM, heightM }: { readonly widthM: number; readonly heightM: number },
): number {
  const isLarge = quality !== 'exact' && widthM * heightM > LARGE_M2;
  return isLarge ? LARGE_OBJECT_CELL_MM : OBJECT_CELL_MM;
}

/** The part of the ground that is drawn, and the cell of the grid. */
interface Place {
  readonly crs: string;
  /** West, south, east and north, in metres. */
  readonly box: readonly [number, number, number, number];
  readonly cellM: number;
}

/** Outlines as a raster of quarter metres, 0 where nothing stands, and where their heights came from. */
export interface DrawnOutlines {
  readonly path: string;
  /** The outlines themselves with `quarters`, `basis` and the field of geometry `outline`, in the layer `ranked`. */
  readonly outlines: string;
  readonly counts: Pick<EstimatedObjects, 'withHeight' | 'withFloors' | 'withTypical'>;
}

/** Draws the outlines of `objects` into a raster in `workDir`; without outlines, only the counts. */
export async function drawOutlines(
  { buildings, floorMm, typicalMm }: ObjectsConfig,
  { crs, box, cellM }: Place,
  runner: GdalRunner,
  workDir: string,
): Promise<Result<DrawnOutlines | null, PackError>> {
  if (buildings === null) return ok(null);
  const [picked, ranked, counted, drawn] = [
    'outlines.gpkg',
    'ranked.gpkg',
    'counts.csv',
    'outlines.tif',
  ].map((name) => join(workDir, name)) as [string, string, string, string];
  for (const file of [picked, ranked, counted, drawn]) rmSync(file, { force: true });
  const edges = box.map(String);

  const picking = await runner.run('ogr2ogr', [
    ...['-f', 'GPKG', picked, buildings.path, '-nln', 'picked'],
    ...['-dialect', 'SQLite', '-sql', buildings.sql],
    ...['-t_srs', crs, '-makevalid', '-clipdst', ...edges, '-nlt', 'PROMOTE_TO_MULTI'],
    ...['-lco', 'GEOMETRY_NAME=outline'],
  ]);
  if (!picking.ok) return picking;

  const [height, floors] = ['height', 'floors'].map((name) => `CAST(${name} AS REAL)`);
  const metres = `CASE WHEN ${String(height)} > 0 THEN ${String(height)}
    WHEN ${String(floors)} > 0 THEN ${String(floors)} * ${String(floorMm / 1000)}
    ELSE ${String(typicalMm / 1000)} END`;
  const basis = `CASE WHEN ${String(height)} > 0 THEN 'withHeight'
    WHEN ${String(floors)} > 0 THEN 'withFloors' ELSE 'withTypical' END`;
  const ranking = await runner.run('ogr2ogr', [
    ...['-f', 'GPKG', ranked, picked, '-nln', 'ranked', '-nlt', 'MULTIPOLYGON'],
    // Numbered anew, since a file is drawn in the order of its numbers.
    '-unsetFid',
    ...['-dialect', 'SQLite', '-sql'],
    // A height that no building has is a fault of the data; the grid cuts it to its own largest anyway.
    `SELECT *, CAST(max(1, min(4000, round(4 * metres))) AS INTEGER) AS quarters
      FROM (SELECT outline, rowid AS place, ${metres} AS metres, ${basis} AS basis FROM picked)
      ORDER BY quarters, place`,
  ]);
  if (!ranking.ok) return ranking;

  const counting = await runner.run('ogr2ogr', [
    ...['-f', 'CSV', counted, ranked, '-dialect', 'SQLite'],
    ...['-sql', 'SELECT basis, count(*) AS buildings FROM ranked GROUP BY basis'],
  ]);
  if (!counting.ok) return counting;
  const counts = { withHeight: 0, withFloors: 0, withTypical: 0 };
  for (const [, name, count] of readFileSync(counted, 'utf8').matchAll(/^"?(\w+)"?,"?(\d+)"?/gm)) {
    if (name !== undefined && name in counts) counts[name as keyof typeof counts] = Number(count);
  }

  const outlineM = Math.min(cellM, Math.max(cellM / OUTLINE_CELLS_ACROSS, OUTLINE_CELL_LEAST_M));
  const drawing = await runner.run('gdal', [
    ...['vector', 'rasterize', '--quiet', '--overwrite', '--input-layer', 'ranked'],
    ...['--attribute-name', 'quarters', '--output-data-type', 'UInt16', '--init', '0'],
    ...['--extent', edges.join(','), '--resolution', `${String(outlineM)},${String(outlineM)}`],
    ...['--output-format', 'GTiff'],
    ...['TILED=YES', 'COMPRESS=DEFLATE', 'BIGTIFF=IF_SAFER'].flatMap((option) => ['--co', option]),
    ...[ranked, drawn],
  ]);
  return drawing.ok ? ok({ path: drawn, outlines: ranked, counts }) : drawing;
}

/**
 * Metres of building on each cell, 0 where less than half of it is built on.
 *
 * @param all - The mean of the outlines' quarter metres with the empty cells.
 * @param built - The mean of the cells that are not empty; no data where all are.
 */
export const buildingsOf = (all: Float32Array, built: Float32Array): Float32Array =>
  all.map((mean, at) => {
    const height = built[at] ?? NaN;
    if (Number.isNaN(mean)) return NaN;
    const isBuilt = height > 0 && mean / height >= BUILT_SHARE - ROUNDING;
    return isBuilt ? height / 4 : 0;
  });

/** Metres of wood on each cell: 0 for low growth, NaN where the map of trees says nothing. */
export const woodsOf = (trees: Float32Array): Float32Array =>
  trees.map((height) => {
    if (height === NO_DATA || Number.isNaN(height)) return NaN;
    return height > WOOD_LEAST_M ? height : 0;
  });

/** The higher of a building and a wood on each cell; where neither is known, nothing stands. */
export const highestOf = (buildings: Float32Array | null, woods: Float32Array | null) =>
  Float32Array.from(buildings ?? woods ?? [], (_, at) =>
    Math.max((buildings?.[at] ?? 0) || 0, (woods?.[at] ?? 0) || 0),
  );

/** The woods without the cells where a building is as high. */
export const woodsBesideBuildings = (woods: Float32Array, buildings: Float32Array | null) =>
  woods.map((height, at) => (height > 0 && height <= (buildings?.[at] ?? 0) ? 0 : height));
