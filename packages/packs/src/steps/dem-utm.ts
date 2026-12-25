/**
 * Step `dem-utm`: the elevation inputs warped into the frame of the pack, one Float32 raster in the
 * working zone (M1 plan 4.9).
 *
 * @remarks
 * Owns: `work/dem_utm.tif`, the working cell and the value that says a cell has no data; rasters
 * like it that the map is drawn from.
 * Does not own: the frame (`frame.ts`).
 * Runs in: Node 24 and 26 only.
 */
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { ok, type Result } from '@miltiadis/domain';
import type { PackBuildConfig } from '../config.ts';
import type { GdalRunner } from '../gdal/runner.ts';
import { EXACT_PLACES, NO_DATA } from '../grid/raw-raster.ts';
import { utmEpsg, type Frame } from './frame.ts';
import type { PackError, Validated } from './validate.ts';

/** A cell that no input covers holds this; it stays no data (M1 plan 3.5). */
export const DEM_NO_DATA = NO_DATA;

/** The raster that the step writes. */
export interface UtmDem {
  readonly path: string;
  /** The side of a cell in metres: whole ones for the working raster. */
  readonly cellM: number;
}

/** Warps every elevation input into the frame, in the order given: a later one lies on top. */
export async function demUtm(
  config: PackBuildConfig,
  validated: Validated,
  frame: Frame,
  runner: GdalRunner,
  workDir: string,
): Promise<Result<UtmDem, PackError>> {
  // Whole metres, so that the cells of a pack lie on a lattice that M2 can count in.
  const cellM = Math.max(1, Math.round(validated.finestCellMm / 1000));
  const inputs = config.elevation.map((input) => input.path);
  const shape = { cellM, isExact: config.quality === 'exact' };
  return demOf(inputs, shape, frame, runner, join(workDir, 'dem_utm.tif'));
}

/** Warps `inputs` into the frame as the file `path`: a later one lies on top. */
export async function demOf(
  inputs: readonly string[],
  { cellM, isExact }: { readonly cellM: number; readonly isExact: boolean },
  frame: Frame,
  runner: GdalRunner,
  path: string,
): Promise<Result<UtmDem, PackError>> {
  const { originEastingM: west, originNorthingM: south, widthM, heightM } = frame;
  rmSync(path, { force: true });
  const run = await runner.run('gdalwarp', [
    '-q',
    '-t_srs',
    utmEpsg(frame),
    '-tr',
    String(cellM),
    String(cellM),
    // Cell edges on multiples of the cell; the raster covers the frame or a little more.
    '-tap',
    '-te',
    ...[west, south, west + widthM, south + heightM].map(String),
    ...(isExact ? ['-r', 'cubic', ...EXACT_PLACES] : ['-r', 'bilinear']),
    '-ot',
    'Float32',
    '-dstnodata',
    String(DEM_NO_DATA),
    ...['TILED=YES', 'BLOCKXSIZE=512', 'BLOCKYSIZE=512', 'COMPRESS=DEFLATE', 'PREDICTOR=3'].flatMap(
      (option) => ['-co', option],
    ),
    '-co',
    'BIGTIFF=IF_SAFER',
    ...inputs,
    path,
  ]);
  return run.ok ? ok({ path, cellM }) : run;
}
