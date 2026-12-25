/**
 * Brings the heights and pictures of a planner's files into the form that the steps of a build read.
 *
 * @remarks
 * Owns: heights in feet, in scaled numbers or above the ellipsoid turned into metres above the sea, the order in which heights lie over each
 * other, and pictures joined into one with three colours of 8 bits.
 * Does not own: warping into the frame of the pack (`../steps/dem-utm.ts`, `../steps/imagery.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 */
import { join } from 'node:path';
import { ok, type Result, type UserError } from '@miltiadis/domain';
import type { BuildContext } from '../pipeline.ts';
import type { GdalRunner } from '../gdal/runner.ts';
import { aboveSea } from './above-sea.ts';
import type { Box, HeightsFile, PictureChange, PictureFile } from './inspect.ts';

const FAST_TIFF = ['TILED=YES', 'COMPRESS=DEFLATE', 'ZLEVEL=1', 'BIGTIFF=IF_SAFER'].flatMap((o) => [
  '--co',
  o,
]);

/** The heights with the finest last, so that they lie over the coarser ones. */
export const coarsestFirst = (files: readonly HeightsFile[]): HeightsFile[] =>
  [...files].sort((a, b) => b.cellMm - a.cellMm);

/**
 * The path of the heights of `file` as a build reads them: its own, or a copy in `workDir`. With `isToSea`
 * they count from the ellipsoid in the file and from the sea in the copy.
 */
export async function heightsInMetres(
  file: HeightsFile,
  name: string,
  isToSea: boolean,
  { runner, workDir, geoidFile }: Pick<BuildContext, 'runner' | 'workDir' | 'geoidFile'>,
): Promise<Result<string, UserError>> {
  let path = file.path;
  if (file.isScaled) {
    const plain = join(workDir, `${name}-unscaled.tif`);
    const args = ['raster', 'unscale', '-q', '--overwrite', '--ot', 'Float32', ...FAST_TIFF];
    const run = await runner.run('gdal', [...args, path, plain]);
    if (!run.ok) return run;
    path = plain;
  }
  if (file.toMetres !== 1) {
    const metres = join(workDir, `${name}-metres.tif`);
    const run = await runner.run('gdal', [
      ...['raster', 'scale', '-q', '--overwrite', '--ot', 'Float32', '--no-clip', ...FAST_TIFF],
      ...['--input-min', '0', '--input-max', '1', '--output-min', '0'],
      ...['--output-max', String(file.toMetres), path, metres],
    ]);
    if (!run.ok) return run;
    path = metres;
  }
  return isToSea ? aboveSea(path, name, runner, workDir, geoidFile) : ok(path);
}

/** The call of `gdal` that writes `to`: the picture `from` after `change`. */
function changeArguments(change: PictureChange, from: string, to: string): string[] {
  const raster = (name: string, ...options: string[]): string[] =>
    ['raster', name, '-q', '--overwrite', ...FAST_TIFF].concat(options, from, to);
  switch (change.how) {
    case 'colour-table':
      return raster('color-map', '--add-alpha');
    case 'eight-bits':
      return raster('scale', '--ot', 'Byte');
    case 'pick-bands':
      return [...raster('select'), ...change.bands.map(String)];
  }
}

/** One picture of three colours from `files`, which lie over each other in order; cut to `box` when joined. */
export async function onePicture(
  files: readonly PictureFile[],
  box: Box,
  runner: GdalRunner,
  workDir: string,
): Promise<Result<string | null, UserError>> {
  const paths: string[] = [];
  for (const [i, { path, changes }] of files.entries()) {
    let last = path;
    for (const [k, change] of changes.entries()) {
      const made = join(workDir, `picture-${String(i)}-${String(k)}.tif`);
      const run = await runner.run('gdal', changeArguments(change, last, made));
      if (!run.ok) return run;
      last = made;
    }
    paths.push(last);
  }
  const [only] = paths;
  if (only === undefined) return ok(null);
  if (paths.length === 1) return ok(only);
  const joined = join(workDir, 'pictures.tif');
  const run = await runner.run('gdalwarp', [
    ...[
      '-q',
      '-overwrite',
      '-t_srs',
      'EPSG:4326',
      '-te_srs',
      'EPSG:4326',
      '-te',
      ...box.map(String),
    ],
    ...['-r', 'bilinear', '-dstalpha', '-wo', 'INIT_DEST=0'],
    ...['TILED=YES', 'COMPRESS=DEFLATE', 'ZLEVEL=1', 'BIGTIFF=IF_SAFER'].flatMap((o) => ['-co', o]),
    ...paths,
    joined,
  ]);
  return run.ok ? ok(joined) : run;
}
