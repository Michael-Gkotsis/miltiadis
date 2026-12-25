/**
 * Heights that count from the WGS 84 ellipsoid, as satellite receivers give them, turned into heights
 * above the sea with the geoid EGM96 (M2 plan 4.16, Q8).
 *
 * @remarks
 * Owns: `aboveSea`, the place of the geoid file in the repository, and the error that a conversion adds,
 * there and back.
 * Does not own: which files need it (`gather-rasters.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * The geoid is `us_nga_egm96_15.tif` of PROJ-data: the height of EGM96 above the ellipsoid every quarter
 * of a degree, in metres, over the whole earth. The National Geospatial-Intelligence Agency of the United
 * States published it as public domain.
 *
 * Both steps write a VRT, a description that GDAL works out while it reads, so a large file takes no
 * second place on the disk.
 */
import { copyFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { err, ok, UserError, type Result } from '@miltiadis/domain';
import * as z from 'zod/mini';
import type { GdalRunner } from '../gdal/runner.ts';

/** The reference of converted heights: height above EGM96. */
export const EGM96 = 'EPSG:5773';

/** The geoid in the repository; an installed application has it elsewhere. */
export const GEOID_FILE = join(import.meta.dirname, '../../geoid/egm96-15.tif');

/** How far EGM96 lies from the mean level of the sea, as its publisher states it at worst, in millimetres. */
const GEOID_ERROR_MM = 1000;

/** The error of heights with the error `errorMm` after the conversion. */
export const convertedErrorMm = (errorMm: number): number =>
  Math.round(Math.hypot(errorMm, GEOID_ERROR_MM));

/** The error that heights had before a conversion after which it is `errorMm`; at least a millimetre. */
export const errorBeforeMm = (errorMm: number): number =>
  Math.max(1, Math.round(Math.sqrt(Math.max(0, errorMm ** 2 - GEOID_ERROR_MM ** 2))));

const Placed = z.object({
  size: z.tuple([z.number(), z.number()]),
  geoTransform: z.tuple([z.number(), z.number(), z.number(), z.number(), z.number(), z.number()]),
  coordinateSystem: z.object({ wkt: z.string() }),
});

const NO_HEIGHT = ['-9999'];

/**
 * The heights of `path`, in metres above the ellipsoid, as heights above EGM96. Cells without a height
 * stay without one. The geoid may lie inside the archive of the application.
 */
export async function aboveSea(
  path: string,
  name: string,
  runner: GdalRunner,
  workDir: string,
  geoidFile: string = GEOID_FILE,
): Promise<Result<string, UserError>> {
  const place = async (file: string): Promise<Result<z.infer<typeof Placed>, UserError>> => {
    const run = await runner.run('gdalinfo', ['-json', file]);
    if (!run.ok) return run;
    const parsed = Placed.safeParse(JSON.parse(run.value.stdout));
    if (parsed.success) return ok(parsed.data);
    return err(new UserError('pack.gdal-failed', { message: 'gdalinfo says no place of heights' }));
  };
  const toVrt = ['-q', '-overwrite', '-of', 'VRT', '-dstnodata', ...NO_HEIGHT];

  let heights = path;
  let placed = await place(heights);
  if (!placed.ok) return placed;
  const [, east, rowTurn, , columnTurn, south] = placed.value.geoTransform;
  if (rowTurn !== 0 || columnTurn !== 0 || east < 0 || south > 0) {
    // The geoid can only be laid on columns that run east and rows that run south.
    heights = join(workDir, `${name}-upright.vrt`);
    const run = await runner.run('gdalwarp', [...toVrt, '-r', 'bilinear', path, heights]);
    if (!run.ok) return run;
    placed = await place(heights);
    if (!placed.ok) return placed;
  }

  // GDAL cannot read inside the archive of the application; Node can.
  const geoid = join(workDir, 'geoid.tif');
  copyFileSync(geoidFile, geoid);
  const system = join(workDir, `${name}-system.wkt`);
  writeFileSync(system, placed.value.coordinateSystem.wkt);
  const { size, geoTransform } = placed.value;
  const [west, cellX, , north, , cellY] = geoTransform;
  const [columns, rows] = size;
  const box = [west, north + rows * cellY, west + columns * cellX, north];
  const undulation = join(workDir, `${name}-geoid.vrt`);
  const laid = await runner.run('gdalwarp', [
    ...[...toVrt, '-novshift', '-r', 'cubic', '-t_srs', system],
    ...['-te', ...box.map(String), '-ts', ...size.map(String), geoid, undulation],
  ]);
  if (!laid.ok) return laid;

  const converted = join(workDir, `${name}-sea.vrt`);
  const run = await runner.run('gdal', [
    // The last option before the output takes one value: `-i` would take the output as a third input.
    ...['raster', 'calc', '-q', '--overwrite', '-i', heights, '-i', undulation, '--of', 'VRT'],
    ...['--no-check-crs', '--no-check-extent'],
    ...['--dialect', 'builtin', '--calc', 'diff', '--flatten', '--ot', 'Float32'],
    ...['--propagate-nodata', '--nodata', ...NO_HEIGHT, converted],
  ]);
  return run.ok ? ok(converted) : run;
}
