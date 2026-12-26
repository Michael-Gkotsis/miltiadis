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
import { LATTICE_M, utmEpsg, type Frame } from './frame.ts';
import type { PackError, Validated } from './validate.ts';

/** A cell that no input covers holds this; it stays no data (M1 plan 3.5). */
export const DEM_NO_DATA = NO_DATA;

/** The raster that the step writes. */
export interface UtmDem {
  readonly path: string;
  /** The side of a cell in metres: whole ones for the working raster. */
  readonly cellM: number;
}

/** How far the working raster of a pack with neighbours reaches beyond its frame, in metres. */
const BEYOND_M = LATTICE_M;

/**
 * Warps every elevation input into the frame, in the order given: a later one lies on top. With `isCut` the pack
 * has others of one area beside it. The raster then reaches a little beyond the frame, so that contours meet at
 * the edge, and every cell is placed by itself, so that both packs work out the same height for it.
 */
export async function demUtm(
  config: PackBuildConfig,
  validated: Validated,
  frame: Frame,
  runner: GdalRunner,
  workDir: string,
  isCut = false,
): Promise<Result<UtmDem, PackError>> {
  // Whole metres, so that the cells of a pack lie on a lattice that M2 can count in.
  const cellM = Math.max(1, Math.round(validated.finestCellMm / 1000));
  const inputs = config.elevation.map((input) => input.path);
  const shape = { cellM, isExact: config.quality === 'exact', isPlaced: isCut };
  const beyond = isCut ? BEYOND_M : 0;
  const reach = {
    ...frame,
    originEastingM: frame.originEastingM - beyond,
    originNorthingM: frame.originNorthingM - beyond,
    widthM: frame.widthM + 2 * beyond,
    heightM: frame.heightM + 2 * beyond,
  };
  return demOf(inputs, shape, reach, runner, join(workDir, 'dem_utm.tif'));
}

/** How a raster of heights is made. */
interface DemShape {
  readonly cellM: number;
  readonly isExact: boolean;
  /** Works out the place of every cell in a pack that is not exact, too. */
  readonly isPlaced?: boolean;
}

/** Warps `inputs` into the frame as the file `path`: a later one lies on top. */
export async function demOf(
  inputs: readonly string[],
  { cellM, isExact, isPlaced = isExact }: DemShape,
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
    ...['-r', isExact ? 'cubic' : 'bilinear'],
    ...(isExact || isPlaced ? EXACT_PLACES : []),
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
