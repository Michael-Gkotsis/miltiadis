/**
 * Step `contours`: contour lines cut from a smoothed copy of the elevation raster, in three layers, as
 * `contours.pmtiles` (M1 plan 3.4, 4.9).
 *
 * @remarks
 * Owns: the smoothing, the three layers and the zoom each starts at.
 * Does not own: the raster it starts from (`dem-utm.ts`); the driver options (`pmtiles-archive.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * Each line is in one layer, so a style draws all three: `contour_100` holds every fourth index
 * contour (every 100 m with the usual 5 m interval and index every 5), `contour_25` the other index
 * contours and `contour_5` the rest. `elev_m` is the height of a line in whole metres.
 */
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { err, ok, UserError, type Result } from '@miltiadis/domain';
import * as z from 'zod/mini';
import type { PackBuildConfig } from '../config.ts';
import type { GdalRunner } from '../gdal/runner.ts';
import { DEM_NO_DATA, type UtmDem } from './dem-utm.ts';
import type { Frame } from './frame.ts';
import { writeArchive, type VectorArchive } from './pmtiles-archive.ts';
import type { PackError } from './validate.ts';

/** The zooms of the contour archive. */
export const CONTOUR_ZOOMS = { min: 11, max: 15 } as const;

/** Every how many index contours one is in the coarsest layer. */
const INDEXES_PER_COARSE = 4;

/** West, south, east and north of a frame, in metres. */
const edgesOf = ({ originEastingM: west, originNorthingM: south, widthM, heightM }: Frame) =>
  [west, south, west + widthM, south + heightM] as const;

/** What the step reads of `ogrinfo -json`: the number of lines of each layer. */
const Counts = z.object({ layers: z.array(z.object({ featureCount: z.number() })) });

/** The three layers: name, first zoom, and the condition on the height `h` of a line. */
function layersOf({ intervalM, indexEvery }: PackBuildConfig['contours']) {
  const index = intervalM * indexEvery;
  const coarse = index * INDEXES_PER_COARSE;
  const h = 'CAST(elev_m AS INTEGER)';
  return [
    { name: 'contour_100', minZoom: 11, where: `${h} % ${String(coarse)} = 0` },
    {
      name: 'contour_25',
      minZoom: 13,
      where: `${h} % ${String(index)} = 0 AND ${h} % ${String(coarse)} <> 0`,
    },
    { name: 'contour_5', minZoom: 14, where: `${h} % ${String(index)} <> 0` },
  ];
}

/**
 * Writes `contours.pmtiles` into `outDir`.
 *
 * `cutTo` is the frame when `dem` reaches beyond it: the lines end at its edge.
 *
 * @returns The archive, or null for ground so flat that no line crosses it: GDAL writes no empty
 *   archive, and a pack has no `contours` layer then.
 */
export async function contours(
  config: PackBuildConfig,
  dem: UtmDem,
  runner: GdalRunner,
  workDir: string,
  outDir: string,
  cutTo: Frame | null = null,
): Promise<Result<VectorArchive | null, PackError>> {
  const smoothed = join(workDir, 'dem_contour.tif');
  const lines = join(workDir, 'contour.gpkg');
  const sorted = join(workDir, 'contour_layers.gpkg');
  for (const file of [smoothed, lines, sorted]) rmSync(file, { force: true });
  // Averaging to a coarser cell takes the noise of fine data out of the lines (M1 plan 13.1, risk 3).
  const cell = String(Math.max(dem.cellM, config.contours.fromCellM));
  const layers = layersOf(config.contours);
  const cut = cutTo === null ? [] : ['-clipdst', ...edgesOf(cutTo).map(String), '-nlt', 'GEOMETRY'];

  const calls: Parameters<GdalRunner['run']>[] = [
    [
      'gdalwarp',
      ['-q', '-tr', cell, cell, '-tap', '-r', 'average', '-dstnodata', String(DEM_NO_DATA)].concat(
        dem.path,
        smoothed,
      ),
    ],
    [
      'gdal_contour',
      ['-q', '-a', 'elev_m', '-i', String(config.contours.intervalM)].concat(
        ['-f', 'GPKG', '-nln', 'contour'],
        smoothed,
        lines,
      ),
    ],
    ...layers.map(({ name, where }, i): Parameters<GdalRunner['run']> => [
      'ogr2ogr',
      [
        '-f',
        'GPKG',
        ...(i === 0 ? [] : ['-update', '-append']),
        sorted,
        lines,
        '-nln',
        name,
        ...cut,
      ].concat(
        '-dialect',
        'SQLite',
        '-sql',
        `SELECT CAST(elev_m AS INTEGER) AS elev_m, geom FROM contour WHERE ${where} ORDER BY elev_m, fid`,
      ),
    ]),
  ];
  for (const call of calls) {
    const run = await runner.run(...call);
    if (!run.ok) return run;
  }

  const info = await runner.run('ogrinfo', ['-json', sorted]);
  if (!info.ok) return info;
  const counts = Counts.safeParse(JSON.parse(info.value.stdout));
  if (!counts.success) {
    return err(new UserError('pack.gdal-failed', { message: 'ogrinfo gave no feature counts' }));
  }
  if (counts.data.layers.every((layer) => layer.featureCount === 0)) return ok(null);

  return writeArchive(runner, sorted, {
    path: join(outDir, 'contours.pmtiles'),
    name: 'contours',
    zooms: CONTOUR_ZOOMS,
    layers: Object.fromEntries(layers.map((layer) => [layer.name, layer.minZoom])),
  });
}
