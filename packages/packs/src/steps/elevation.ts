/**
 * Step `elevation`: the display elevation of the pack as `elevation.pmtiles`, a picture for hillshade and
 * the map in 3D (M1 plan 3.5, 4.9), and as `surface.pmtiles` the same with trees and buildings (ADR-0089).
 *
 * @remarks
 * Owns: filling the holes of a copy of the working raster, the warp of each zoom to Web Mercator and
 * the archive.
 * Does not own: the working raster, which keeps its holes (`dem-utm.ts`); cutting it into tiles
 * (`../raster/dem-tiler.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * Small holes are filled from their edges (`gdal raster fill-nodata`, at most 100 cells away, which
 * needs GDAL 3.11). What is left is drawn at the lowest height of the pack, so that a survey of a hill does
 * not stand on a cliff down to the sea; around a pack without holes the ground is drawn at 0 m.
 *
 * DETERMINISM: one thread and tiles in tile-id order. Test: `../fixture-pack.golden.test.ts`.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { err, ok, UserError, type Result } from '@miltiadis/domain';
import * as z from 'zod/mini';
import { PmtilesWriter } from '../pmtiles/writer.ts';
import { zlibDeflate } from '../pmtiles/zlib-deflate.ts';
import type { PackBuildConfig } from '../config.ts';
import { probeGdal, type GdalRunner } from '../gdal/runner.ts';
import { tileElevation } from '../raster/dem-tiler.ts';
import {
  maxZoomFor,
  mercatorBounds,
  pixelMetres,
  RASTER_MIN_ZOOM,
  tileRange,
  type TileRange,
} from '../raster/mercator.ts';
import { ELEVATION_TILE_PX } from '../read-archive.ts';
import { DEM_NO_DATA, demOf, type UtmDem } from './dem-utm.ts';
import type { PackFraming } from './frame.ts';
import type { PackError, Validated } from './validate.ts';

/** The code of a pack whose files have no height in it. */
export const PACK_NO_HEIGHTS = 'pack.no-heights';

/** `gdal raster fill-nodata` is new in GDAL 3.11. */
const MIN_GDAL_FILL = [3, 11] as const;

/** How far, in cells, a hole is filled from its edge. */
const FILL_CELLS = 100;

/** A pixel up to this many cells wide shows the heights as they are. */
const NEAR_ENOUGH = 1.1;

/** What the step reads of `gdalinfo -json -stats`. */
const Stats = z.object({
  bands: z.array(
    z.object({
      metadata: z.object({
        '': z.object({ STATISTICS_VALID_PERCENT: z.string(), STATISTICS_MINIMUM: z.string() }),
      }),
    }),
  ),
});

/** An archive that the step writes. */
export interface ElevationArchive {
  readonly path: string;
  /** True when a cell of the working raster had no data. */
  readonly noDataFilled: boolean;
}

/**
 * The raster to warp from: the working raster, or a copy with its holes filled. `emptyM` is what a cell gets
 * that has no height even so; the tiles show no data as 0 m.
 */
async function filled(
  dem: UtmDem,
  runner: GdalRunner,
  workDir: string,
): Promise<Result<{ path: string; hadHoles: boolean; emptyM: number }, PackError>> {
  const info = await runner.run('gdalinfo', ['-json', '-stats', dem.path]);
  if (!info.ok) return info;
  const stats = Stats.safeParse(JSON.parse(info.value.stdout));
  const found = stats.success ? stats.data.bands[0]?.metadata[''] : undefined;
  if (found === undefined) {
    const message = 'the elevation inputs cover no cell of the pack';
    return err(new UserError(PACK_NO_HEIGHTS, { message }));
  }
  if (Number(found.STATISTICS_VALID_PERCENT) >= 100) {
    return ok({ path: dem.path, hadHoles: false, emptyM: DEM_NO_DATA });
  }

  const versions = await probeGdal(runner, MIN_GDAL_FILL);
  if (!versions.ok) return versions;
  const path = join(workDir, 'dem_filled.tif');
  const run = await runner.run(
    'gdal',
    ['raster', 'fill-nodata', '--quiet', '--overwrite'].concat(
      '--max-distance',
      String(FILL_CELLS),
      dem.path,
      path,
    ),
  );
  return run.ok
    ? ok({ path, hadHoles: true, emptyM: Math.floor(Number(found.STATISTICS_MINIMUM)) })
    : run;
}

/** The archives that the step writes. */
export interface HeightArchives {
  readonly ground: ElevationArchive;
  /** The ground with trees and buildings; null for a pack without their heights. */
  readonly surface: ElevationArchive | null;
}

/**
 * Writes `elevation.pmtiles` into `outDir`, and `surface.pmtiles` when there are heights of the surface.
 * `working` is the working raster of the ground, `gridCellMm` the cell of the heights for analysis, null for a
 * pack without them. `surfaces` are the heights of the surface, a later one over an earlier one.
 */
export async function elevation(
  config: PackBuildConfig,
  validated: Validated,
  framing: PackFraming,
  working: UtmDem,
  gridCellMm: number | null,
  surfaces: readonly string[],
  runner: GdalRunner,
  workDir: string,
  outDir: string,
): Promise<Result<HeightArchives, PackError>> {
  const isExact = config.quality === 'exact';
  // The working raster has cells of a metre or more; the map of an exact pack shows finer heights too.
  const isFiner = isExact && gridCellMm !== null && gridCellMm < 1000;
  const shape = { cellM: isFiner ? gridCellMm / 1000 : working.cellM, isExact };
  const inputs = config.elevation.map(({ path }) => path);
  const warp = (paths: readonly string[], name: string) =>
    demOf(paths, shape, framing.frame, runner, join(workDir, name));
  const write = (key: 'elevation' | 'surface', dem: UtmDem) =>
    archiveOf(key, dem, config, validated, framing, runner, workDir, outDir);

  const bare = isFiner ? await warp(inputs, 'dem_fine.tif') : ok(working);
  if (!bare.ok) return bare;
  const ground = await write('elevation', bare.value);
  if (!ground.ok) return ground;
  if (surfaces.length === 0) return ok({ ground: ground.value, surface: null });
  // Where the surface has no height, it is the ground.
  const over = await warp([...inputs, ...surfaces], 'dem_surface.tif');
  if (!over.ok) return over;
  const surface = await write('surface', over.value);
  return surface.ok ? ok({ ground: ground.value, surface: surface.value }) : surface;
}

/**
 * Warps the rasters `from`, a later one over an earlier one, to the pixels of the tiles of `range`, as raw
 * heights in the file `raw`; a pixel without a height gets `emptyM`.
 */
export function warpToTiles(
  from: readonly string[],
  range: TileRange,
  how: 'bilinear' | 'average',
  emptyM: number,
  raw: string,
  runner: GdalRunner,
): ReturnType<GdalRunner['run']> {
  const size = [range.maxX - range.minX + 1, range.maxY - range.minY + 1];
  return runner.run('gdalwarp', [
    '-q',
    '-overwrite',
    '-t_srs',
    'EPSG:3857',
    '-te',
    ...mercatorBounds(range).map(String),
    '-ts',
    ...size.map((tiles) => String(tiles * ELEVATION_TILE_PX)),
    '-r',
    how,
    '-ot',
    'Float32',
    '-dstnodata',
    String(emptyM),
    '-of',
    'ENVI',
    ...from,
    raw,
  ]);
}

/** Writes the heights of `dem` as the archive `key` into `outDir`. */
async function archiveOf(
  key: 'elevation' | 'surface',
  dem: UtmDem,
  config: PackBuildConfig,
  validated: Validated,
  framing: PackFraming,
  runner: GdalRunner,
  workDir: string,
  outDir: string,
): Promise<Result<ElevationArchive, PackError>> {
  const isExact = config.quality === 'exact';
  const source = await filled(dem, runner, workDir);
  if (!source.ok) return source;
  const { extentE7 } = framing;
  const centreLat = (extentE7.minLatE7 + extentE7.maxLatE7) / 2e7;
  // Finer tiles than the raster would only add size.
  const cellM = Math.max(validated.finestCellMm / 1000, dem.cellM);
  const coarse = maxZoomFor(cellM, centreLat, ELEVATION_TILE_PX);
  // An exact pack draws no pixel that is clearly coarser than its heights.
  const isTooCoarse = pixelMetres(coarse, centreLat, ELEVATION_TILE_PX) > NEAR_ENOUGH * cellM;
  const zMax = coarse + Number(isExact && isTooCoarse);
  const levels = join(workDir, key);
  mkdirSync(levels, { recursive: true });

  const path = join(outDir, `${key}.pmtiles`);
  const writer = new PmtilesWriter(path, {
    tileType: 'png',
    tileCompression: 'none',
    bounds: extentE7,
    center: {
      lonE7: Math.round((extentE7.minLonE7 + extentE7.maxLonE7) / 2),
      latE7: Math.round((extentE7.minLatE7 + extentE7.maxLatE7) / 2),
      zoom: RASTER_MIN_ZOOM,
    },
    metadata: { name: key, encoding: 'terrarium' },
  });
  try {
    for (let zoom = RASTER_MIN_ZOOM; zoom <= zMax; zoom += 1) {
      const range = tileRange(extentE7, zoom);
      const raw = join(levels, `z${String(zoom)}.bin`);
      // Detail at the last zoom, the mean of the cells under a pixel below it.
      const how = zoom === zMax ? 'bilinear' : 'average';
      const run = await warpToTiles(
        [source.value.path],
        range,
        how,
        source.value.emptyM,
        raw,
        runner,
      );
      if (!run.ok) return run;
      await tileElevation(raw, range, config.demStepInv, writer, zlibDeflate);
    }
    await writer.finish();
  } finally {
    writer.abort();
  }
  return ok({ path, noDataFilled: source.value.hadHoles });
}
