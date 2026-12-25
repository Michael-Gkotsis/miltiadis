/**
 * Step `imagery`: the optional imagery of the pack as `imagery.pmtiles`: `gdal raster tile` cuts an XYZ
 * folder and our writer packs it (M1 plan 3.4, 4.9).
 *
 * @remarks
 * Owns: the warp to the tiles of the pack.
 * Does not own: cutting the tiles and their archive (`../raster/tile-archive.ts`); the check of the input
 * (`validate.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * Imagery is a picture, not data: a lossy format is allowed (M1 plan 3.4). An exact pack holds every pixel of
 * it unchanged at its last zoom instead: the nearest pixel, at a zoom that skips none, without loss. Ground that the input does
 * not cover is transparent in PNG and WebP and black in JPEG.
 *
 * DETERMINISM: the number of threads changes no tile, and our writer takes the tiles in a fixed order.
 */
import { join } from 'node:path';
import { DataError, err, ok, type Result } from '@miltiadis/domain';
import type { PackBuildConfig } from '../config.ts';
import type { GdalRunner } from '../gdal/runner.ts';
import { everyPixelZoom } from '../quality.ts';
import {
  maxZoomFor,
  mercatorBounds,
  RASTER_MAX_ZOOM,
  RASTER_MIN_ZOOM,
  tileRange,
} from '../raster/mercator.ts';
import { TILE_PX, writeTileArchive } from '../raster/tile-archive.ts';
import type { PackFraming } from './frame.ts';
import type { PackError, Validated } from './validate.ts';

/**
 * How far the place of a pixel may be off, in pixels of the pack. `everyPixelZoom` leaves twice this much
 * room, so every pixel of the input is still taken; without the option GDAL allows an eighth.
 */
const NEAR_PLACES = ['-et', '0.01'];

/** How several pictures are kept until they are cut into tiles: without loss, and quickly. */
const ONE_FILE = [
  'TILED=YES',
  'COMPRESS=ZSTD',
  'ZSTD_LEVEL=1',
  'SPARSE_OK=TRUE',
  'BIGTIFF=IF_SAFER',
];

/** The archive the step writes. */
export interface ImageryArchive {
  readonly path: string;
}

/** Writes `imagery.pmtiles` into `outDir`, or nothing for a configuration without imagery. */
export async function imagery(
  config: PackBuildConfig,
  validated: Validated,
  framing: PackFraming,
  runner: GdalRunner,
  workDir: string,
  outDir: string,
): Promise<Result<ImageryArchive | null, PackError>> {
  const input = config.imagery;
  if (input === null) return ok(null);
  const { extentE7 } = framing;
  const centreLat = (extentE7.minLatE7 + extentE7.maxLatE7) / 2e7;
  const { pictures } = validated;
  const finestM = Math.min(...pictures.map(({ cellMm }) => cellMm)) / 1000;
  const isExact = config.quality === 'exact';
  const latitudes = [extentE7.minLatE7 / 1e7, extentE7.maxLatE7 / 1e7] as const;
  const zMax = isExact
    ? everyPixelZoom(pictures, latitudes, TILE_PX, {
        min: RASTER_MIN_ZOOM,
        max: RASTER_MAX_ZOOM,
      })
    : maxZoomFor(finestM, centreLat, TILE_PX);
  const range = tileRange(extentE7, zMax);
  const under = input.under ?? [];
  // A virtual raster holds one input only, so several are laid over each other in a file.
  const isOne = under.length === 0;
  const warped = join(workDir, isOne ? 'imagery.vrt' : 'imagery.tif');
  const size = [range.maxX - range.minX + 1, range.maxY - range.minY + 1];

  // Named one by one: with `-dstalpha` GDAL takes a transparency band of the input for one more colour.
  const colours = Array.from({ length: validated.imageryColours }, (_, i) => ['-b', String(i + 1)]);
  const warp = await runner.run(
    'gdalwarp',
    [
      '-q',
      '-overwrite',
      ...(isOne ? ['-of', 'VRT'] : ONE_FILE.flatMap((option) => ['-co', option])),
    ].concat(
      ['-t_srs', 'EPSG:3857', '-te'],
      mercatorBounds(range).map(String),
      ['-ts', ...size.map((tiles) => String(tiles * TILE_PX))],
      isExact ? ['-r', 'near', ...NEAR_PLACES] : ['-r', 'bilinear'],
      // JPEG has no transparency.
      input.format === 'jpeg' ? [] : [...colours.flat(), '-dstalpha'],
      [...under, input.path, warped],
    ),
  );
  if (!warp.ok) return warp;
  const path = join(outDir, 'imagery.pmtiles');
  const count = await writeTileArchive(runner, {
    picture: warped,
    folder: join(workDir, 'imagery-tiles'),
    path,
    name: 'imagery',
    format: input.format,
    isLossless: isExact && input.format === 'webp',
    resampling: isExact ? 'near' : 'bilinear',
    zooms: { min: RASTER_MIN_ZOOM, max: zMax },
    extentE7,
  });
  if (!count.ok) return count;
  if (count.value === 0) {
    const message = 'the imagery does not cover the pack';
    return err(new DataError('pack.input-invalid', { field: 'imagery' }, { message }));
  }
  return ok({ path });
}
