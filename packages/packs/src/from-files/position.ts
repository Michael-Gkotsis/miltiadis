/**
 * Where a planner's file lies when it does not say so itself: by the `.prj` beside it, by the coordinate
 * system that the planner names, or by the columns of a table (M2 plan 1.9, T185).
 *
 * @remarks
 * Owns: finding the `.prj`, the copies that carry a system, and the names of columns with coordinates.
 * Does not own: what a file holds (`inspect.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * Nothing is guessed: numbers without a system stay without one until the planner says which it is. The one
 * exception is a table whose columns are called longitude and latitude and hold degrees.
 *
 * A system that cannot be right for the numbers of a file is not taken, so the planner is asked again.
 *
 * SECURITY: a system that the planner names is an EPSG number and nothing else (`isSystem`), so it cannot be
 * a file or an address to GDAL.
 */
import { readdirSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { ok, type Result, type UserError } from '@miltiadis/domain';
import { stemOf } from '../file-names.ts';
import type { GdalRunner } from '../gdal/runner.ts';
import { isLikeUtm } from './file-facts.ts';

/** Whether `text` names a coordinate system as the planner may: `EPSG:2100`. */
export const isSystem = (text: string): boolean => /^EPSG:\d{4,6}$/.test(text);

/** The `.prj` that belongs to the file at `path`, or null. */
export function prjBeside(path: string): string | null {
  const wanted = [`${stemOf(path)}.prj`, `${basename(path)}.prj`].map((name) => name.toLowerCase());
  const found = readdirSync(dirname(path)).find((name) => wanted.includes(name.toLowerCase()));
  return found === undefined ? null : join(dirname(path), found);
}

/** In metres: numbers this small both ways are those of a drawing that counts from a corner of its own. */
const OWN_CORNER = 20_000;
/** The eastings, in metres, at which systems like UTM are used; Norway and Sweden go far beyond a zone. */
const UTM_REACH = [-500_000, 1_500_000] as const;

/**
 * Whether numbers from `[west, south, east, north]` can be places in the system `wkt`. Numbers as small as
 * degrees do not count as metres, nor metres as degrees, and a system of heights alone places nothing.
 */
export function isPlaceIn(wkt: string, extent: readonly number[]): boolean {
  const [west = NaN, south = NaN, east = NaN, north = NaN] = extent;
  const isLikeDegrees = west >= -360 && east <= 360 && south >= -90 && north <= 90;
  if (/\bPROJCRS\[/.test(wkt)) {
    // In a zone of UTM they would lie in the sea off Africa; other systems have their origin inland.
    const isOwn = Math.max(...extent.map(Math.abs)) < OWN_CORNER && isLikeUtm(wkt);
    // North before east: 4,200,000 m to the east is half way round the earth from every zone.
    const isTurned = isLikeUtm(wkt) && (west < UTM_REACH[0] || east > UTM_REACH[1]);
    return extent.every(Number.isFinite) && !isLikeDegrees && !isOwn && !isTurned;
  }
  return /\bGEOGCRS\[/.test(wkt) && isLikeDegrees;
}

/** A picture or grid that lies in the system `crs`: a small file in `workDir` that points to `path`. */
export async function placedRaster(
  path: string,
  crs: string,
  runner: GdalRunner,
  workDir: string,
): Promise<Result<string, UserError>> {
  const placed = join(workDir, `${randomUUID().slice(0, 8)}.vrt`);
  const made = await runner.run('gdal', ['raster', 'convert', '-q', '--of', 'VRT', path, placed]);
  if (!made.ok) return made;
  const named = await runner.run('gdal', ['raster', 'edit', '-q', '--crs', crs, placed]);
  return named.ok ? ok(placed) : named;
}

/** A copy in `workDir` of the shapes at `path`, in the system `crs`. */
export async function placedShapes(
  path: string,
  crs: string,
  openWith: readonly string[],
  runner: GdalRunner,
  workDir: string,
): Promise<Result<string, UserError>> {
  const placed = join(workDir, `${randomUUID().slice(0, 8)}.gpkg`);
  const run = await runner.run('ogr2ogr', [
    ...['-f', 'GPKG', '-a_srs', crs, '-unsetFid', '-lco', 'FID=gpkg_fid'],
    ...openWith,
    ...[placed, path],
  ]);
  return run.ok ? ok(placed) : run;
}

/** The names of columns with degrees; capital letters do not matter. */
const DEGREES = {
  x: ['lon', 'lng', 'long', 'longitude', 'mikos', 'μήκος', 'γεωγραφικό μήκος'],
  y: ['lat', 'latitude', 'platos', 'πλάτος', 'γεωγραφικό πλάτος'],
} as const;
/** Those with metres, or with nobody knows what. */
const NUMBERS = {
  x: ['x', 'easting', 'east', 'e', 'x_coord', 'point_x', 'xcoord'],
  y: ['y', 'northing', 'north', 'n', 'y_coord', 'point_y', 'ycoord'],
} as const;

/** The arguments with which GDAL makes points of the rows of a table. */
export function tableArguments(path: string): string[] {
  if (!/\.csv$/i.test(path)) return [];
  return (['x', 'y'] as const).flatMap((axis) => [
    '-oo',
    `${axis.toUpperCase()}_POSSIBLE_NAMES=${[...DEGREES[axis], ...NUMBERS[axis]].join(',')}`,
  ]);
}

/** Whether a table with these columns, whose points lie in `extent`, gives longitude and latitude. */
export function isInDegrees(columns: readonly string[], extent: readonly number[]): boolean {
  const names = new Set(columns.map((name) => name.toLowerCase()));
  const has = (axis: 'x' | 'y'): boolean => DEGREES[axis].some((name) => names.has(name));
  const [west = 999, south = 999, east = 999, north = 999] = extent;
  return has('x') && has('y') && west >= -180 && east <= 180 && south >= -90 && north <= 90;
}
