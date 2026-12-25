/**
 * Step `imagery`: the optional imagery of the pack as `imagery.pmtiles`: `gdal raster tile` cuts an XYZ
 * folder and our writer packs it (M1 plan 3.4, 4.9).
 *
 * @remarks
 * Owns: the warp to the tiles of the pack, the call that cuts them and the archive.
 * Does not own: packing the folder (`../raster/imagery-pack.ts`); the check of the input
 * (`validate.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * Imagery is a picture, not data: a lossy format is allowed (M1 plan 3.4). An exact pack holds every pixel of
 * it unchanged at its last zoom instead: the nearest pixel, at a zoom that skips none, without loss. Ground
 * that the input does not cover is transparent in PNG and WebP and black in JPEG.
 *
 * DETERMINISM: the number of threads changes no tile, and our writer takes the tiles in a fixed order.
 */
import { rmSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { DataError, err, ok, type Result } from '@miltiadis/domain';
import { PmtilesWriter } from '../pmtiles/writer.ts';
import type { PackBuildConfig } from '../config.ts';
import type { GdalRunner } from '../gdal/runner.ts';
import { packTiles, tileFiles } from '../raster/imagery-pack.ts';
import { everyPixelZoom } from '../quality.ts';
import {
  maxZoomFor,
  mercatorBounds,
  RASTER_MAX_ZOOM,
  RASTER_MIN_ZOOM,
  tileRange,
} from '../raster/mercator.ts';
import type { PackFraming } from './frame.ts';
import type { PackError, Validated } from './validate.ts';

/** The edge of an imagery tile, in pixels (M1 plan 3.4). */
export const IMAGERY_TILE_PX = 256;

/**
 * How far the place of a pixel may be off, in pixels of the pack. `everyPixelZoom` leaves twice this much
 * room, so every pixel of the input is still taken; without the option GDAL allows an eighth.
 */
const NEAR_PLACES = ['-et', '0.01'];

/** How several pictures without transparency are kept until they are cut: without loss, and quickly. */
const ONE_FILE = [
  'TILED=YES',
  'COMPRESS=ZSTD',
  'ZSTD_LEVEL=1',
  'SPARSE_OK=TRUE',
  'BIGTIFF=IF_SAFER',
];

/** The GDAL name and the file extension of each format. */
export const FORMATS = {
  png: { driver: 'PNG', extension: 'png' },
  webp: { driver: 'WEBP', extension: 'webp' },
  jpeg: { driver: 'JPEG', extension: 'jpg' },
} as const;

/** How the tiles of a photo are written. */
export type ImageryFormat = keyof typeof FORMATS;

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
    ? everyPixelZoom(pictures, latitudes, IMAGERY_TILE_PX, {
        min: RASTER_MIN_ZOOM,
        max: RASTER_MAX_ZOOM,
      })
    : maxZoomFor(finestM, centreLat, IMAGERY_TILE_PX);
  const range = tileRange(extentE7, zMax);
  const under = input.under ?? [];
  // Several pictures are turned one by one and laid over each other, all virtually: written out they take
  // several times the room of the pack. Without a transparency band nothing would say where each one ends,
  // so for JPEG they are laid over each other in a file.
  const isJpeg = input.format === 'jpeg';
  const isStack = under.length > 0 && !isJpeg;
  const isFile = under.length > 0 && isJpeg;
  const warped = join(workDir, isFile ? 'imagery.tif' : 'imagery.vrt');
  const folder = join(workDir, 'imagery-tiles');
  rmSync(folder, { recursive: true, force: true });
  const { driver, extension } = FORMATS[input.format];
  const size = [range.maxX - range.minX + 1, range.maxY - range.minY + 1] as const;

  // Named one by one: with `-dstalpha` GDAL takes a transparency band of the input for one more colour.
  const colours = Array.from({ length: validated.imageryColours }, (_, i) => ['-b', String(i + 1)]);
  // The runner sets one thread for every other call.
  const cores = String(availableParallelism());
  const bounds = mercatorBounds(range);
  const warp = (inputs: readonly string[], place: readonly string[], output: string) =>
    [
      'gdalwarp',
      [
        ...['-q', '-overwrite', '-t_srs', 'EPSG:3857', ...place],
        ...(isFile ? ONE_FILE.flatMap((option) => ['-co', option]) : ['-of', 'VRT']),
        ...(isExact ? ['-r', 'near', ...NEAR_PLACES] : ['-r', 'bilinear']),
        ...(isJpeg ? [] : [...colours.flat(), '-dstalpha']),
        ...inputs,
        output,
      ],
    ] satisfies Parameters<GdalRunner['run']>;
  const bandNames = [
    ...(validated.imageryColours === 1 ? ['gray'] : ['red', 'green', 'blue']),
    'alpha',
  ].flatMap((name, i) => ['--color-interpretation', `${String(i + 1)}=${name}`]);
  const pictureFiles = [...under, input.path];
  const layers = pictureFiles.map((_, i) => join(workDir, `imagery-${String(i)}.vrt`));
  // Each picture on the pixels of the tiles, which start at the corner of the world.
  const pixel = String((bounds[2] - bounds[0]) / (size[0] * IMAGERY_TILE_PX));
  const place = ['-te', ...bounds.map(String)].concat(
    '-ts',
    size.map((tiles) => String(tiles * IMAGERY_TILE_PX)),
  );
  const stack: Parameters<GdalRunner['run']>[] = pictureFiles.flatMap((file, i) => {
    const layer = layers[i] ?? '';
    return [
      warp([file], ['-tr', pixel, pixel, '-tap'], layer),
      // Files name their bands differently, and only bands of the same names are laid over each other.
      ['gdal', ['raster', 'edit', '--quiet', ...bandNames, layer]],
    ];
  });
  stack.push([
    'gdal',
    ['raster', 'mosaic', '--quiet', '--of', 'VRT', '--overwrite']
      .concat('--resolution', `${pixel},${pixel}`, '--bbox', bounds.join(','))
      .concat(layers, warped),
  ]);
  const calls: Parameters<GdalRunner['run']>[] = [
    ...(isStack ? stack : [warp(pictureFiles, place, warped)]),
    [
      'gdal',
      ['raster', 'tile', '--quiet', '--tiling-scheme', 'WebMercatorQuad', '--convention', 'xyz']
        .concat('--min-zoom', String(RASTER_MIN_ZOOM), '--max-zoom', String(zMax))
        .concat('--tile-size', String(IMAGERY_TILE_PX), '--output-format', driver)
        .concat('--resampling', isExact ? 'near' : 'bilinear', '--overview-resampling', 'average')
        .concat(isExact && input.format === 'webp' ? ['--co', 'LOSSLESS=YES'] : [])
        .concat(
          '--skip-blank',
          '--webviewer',
          'none',
          '--num-threads',
          cores,
          '--config',
          `GDAL_NUM_THREADS=${cores}`,
          warped,
          folder,
        ),
    ],
  ];
  for (const call of calls) {
    const run = await runner.run(...call);
    if (!run.ok) return run;
  }

  const tiles = tileFiles(folder, extension);
  if (tiles.length === 0) {
    const message = 'the imagery does not cover the pack';
    return err(new DataError('pack.input-invalid', { field: 'imagery' }, { message }));
  }
  const path = join(outDir, 'imagery.pmtiles');
  const writer = new PmtilesWriter(path, {
    tileType: input.format,
    tileCompression: 'none',
    bounds: extentE7,
    center: {
      lonE7: Math.round((extentE7.minLonE7 + extentE7.maxLonE7) / 2),
      latE7: Math.round((extentE7.minLatE7 + extentE7.maxLatE7) / 2),
      zoom: RASTER_MIN_ZOOM,
    },
    metadata: { name: 'imagery' },
  });
  try {
    packTiles(tiles, writer);
    await writer.finish();
  } finally {
    writer.abort();
  }
  return ok({ path });
}
