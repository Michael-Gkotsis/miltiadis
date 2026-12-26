/**
 * Cuts a picture in Web Mercator into tiles and puts them into one PMTiles archive.
 *
 * @remarks
 * Owns: `writeTileArchive`: the call of `gdal raster tile`, the folder of tiles and the archive.
 * Does not own: bringing a picture to Web Mercator (`../steps/imagery.ts`, `../sheet/build-sheet.ts`),
 * finding the tiles in the folder (`imagery-pack.ts`) or the container (`../pmtiles/writer.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * DETERMINISM: the number of threads changes no tile, and our writer takes the tiles in a fixed order.
 */
import { rmSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { ok, type PackManifest, type Result, type UserError } from '@miltiadis/domain';
import type { GdalRunner } from '../gdal/runner.ts';
import { PmtilesWriter } from '../pmtiles/writer.ts';
import { packTiles, tileFiles } from './imagery-pack.ts';

/** The edge of a tile of pictures, in pixels (M1 plan 3.4). */
export const TILE_PX = 256;

/** The GDAL name and the file extension of each format. */
export const FORMATS = {
  png: { driver: 'PNG', extension: 'png' },
  webp: { driver: 'WEBP', extension: 'webp' },
  jpeg: { driver: 'JPEG', extension: 'jpg' },
} as const;

/** How the tiles of a photo are written. */
export type ImageryFormat = keyof typeof FORMATS;

/** What is cut and what the archive says of itself. */
export interface TileArchive {
  /** A picture in EPSG:3857 whose edges are edges of tiles of the last zoom. */
  readonly picture: string;
  /** An empty or absent folder for the tiles before they are packed. */
  readonly folder: string;
  readonly path: string;
  readonly name: string;
  readonly format: ImageryFormat;
  /** For WebP: whether every pixel stays as it is. */
  readonly isLossless: boolean;
  readonly resampling: 'near' | 'bilinear' | 'cubic';
  readonly zooms: { readonly min: number; readonly max: number };
  readonly extentE7: PackManifest['extentE7'];
}

/** Writes the archive and gives the number of its tiles; with 0 there is no archive. */
export async function writeTileArchive(
  runner: GdalRunner,
  archive: TileArchive,
): Promise<Result<number, UserError>> {
  const { picture, folder, path, name, format, isLossless, resampling, zooms, extentE7 } = archive;
  rmSync(folder, { recursive: true, force: true });
  const { driver, extension } = FORMATS[format];
  // The runner sets one thread for every other call.
  const cores = String(availableParallelism());
  const run = await runner.run(
    'gdal',
    ['raster', 'tile', '--quiet', '--tiling-scheme', 'WebMercatorQuad', '--convention', 'xyz']
      .concat('--min-zoom', String(zooms.min), '--max-zoom', String(zooms.max))
      .concat('--tile-size', String(TILE_PX), '--output-format', driver)
      .concat('--resampling', resampling, '--overview-resampling', 'average')
      .concat(isLossless ? ['--co', 'LOSSLESS=YES'] : [])
      .concat('--skip-blank', '--webviewer', 'none', '--num-threads', cores)
      .concat('--config', `GDAL_NUM_THREADS=${cores}`, picture, folder),
  );
  if (!run.ok) return run;
  const tiles = tileFiles(folder, extension);
  if (tiles.length === 0) return ok(0);
  const writer = new PmtilesWriter(path, {
    tileType: format,
    tileCompression: 'none',
    bounds: extentE7,
    center: {
      lonE7: Math.round((extentE7.minLonE7 + extentE7.maxLonE7) / 2),
      latE7: Math.round((extentE7.minLatE7 + extentE7.maxLatE7) / 2),
      zoom: zooms.min,
    },
    metadata: { name },
  });
  try {
    packTiles(tiles, writer);
    await writer.finish();
  } finally {
    writer.abort();
  }
  rmSync(folder, { recursive: true, force: true });
  return ok(tiles.length);
}
