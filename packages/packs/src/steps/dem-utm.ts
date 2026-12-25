/**
 * Step `dem-utm`: the elevation inputs warped into the frame of the pack, one Float32 raster in the
 * working zone (M1 plan 4.9).
 *
 * @remarks
 * Owns: `work/dem_utm.tif`, the working cell and the value that says a cell has no data. M2's grid
 * store starts from this file.
 * Does not own: the frame (`frame.ts`).
 * Runs in: Node 24 and 26 only.
 */
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { ok, type Result } from '@miltiadis/domain';
import type { PackBuildConfig } from '../config.ts';
import type { GdalRunner } from '../gdal/runner.ts';
import { NO_DATA } from '../grid/raw-raster.ts';
import type { Frame } from './frame.ts';
import type { PackError, Validated } from './validate.ts';

/** A cell that no input covers holds this; it stays no data (M1 plan 3.5). */
export const DEM_NO_DATA = NO_DATA;

/** The raster that the step writes. */
export interface UtmDem {
  readonly path: string;
  /** The side of a cell, in whole metres. */
  readonly cellM: number;
}

/** The EPSG code of the frame's zone on WGS 84. */
export const utmEpsg = (frame: Pick<Frame, 'utmZone' | 'hemisphere'>): string =>
  `EPSG:${String((frame.hemisphere === 'N' ? 32600 : 32700) + frame.utmZone)}`;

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
  const path = join(workDir, 'dem_utm.tif');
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
    '-r',
    'bilinear',
    '-ot',
    'Float32',
    '-dstnodata',
    String(DEM_NO_DATA),
    ...['TILED=YES', 'BLOCKXSIZE=512', 'BLOCKYSIZE=512', 'COMPRESS=DEFLATE', 'PREDICTOR=3'].flatMap(
      (option) => ['-co', option],
    ),
    '-co',
    'BIGTIFF=IF_SAFER',
    ...config.elevation.map((input) => input.path),
    path,
  ]);
  return run.ok ? ok({ path, cellM }) : run;
}
