/**
 * Brings the heights and pictures of a planner's files into the form that the steps of a build read.
 *
 * @remarks
 * Owns: heights in feet, in scaled numbers or above the ellipsoid turned into metres above the sea, the order in which files lie over each
 * other, and pictures brought to colours of 8 bits.
 * Does not own: warping into the frame of the pack (`../steps/dem-utm.ts`, `../steps/imagery.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ok, type Result, type UserError } from '@miltiadis/domain';
import type { BuildContext } from '../pipeline.ts';
import type { GdalRunner } from '../gdal/runner.ts';
import { aboveSea } from './above-sea.ts';
import type { HeightsFile, PictureChange, PictureFile } from './inspect.ts';

const FAST_TIFF = ['TILED=YES', 'COMPRESS=DEFLATE', 'ZLEVEL=1', 'BIGTIFF=IF_SAFER'].flatMap((o) => [
  '--co',
  o,
]);

/** Heights or pictures with the finest last, so that they lie over the coarser ones. */
export const coarsestFirst = <T extends { readonly cellMm: number }>(files: readonly T[]): T[] =>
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

/** The values that are drawn black and white. */
type Brightness = readonly [darkest: number, brightest: number];

/** Pixels on the longer side of the copy from which the brightness is read. */
const SAMPLE_PX = 1024;
/** The part of the pixels that may be darker than black and brighter than white: clouds, deep shade. */
const CUT_OFF = 0.02;

/**
 * The brightness at which deep pictures are cut to 8 bits, one for all of them, so that neighbours match and
 * colours stay as they are. Clouds and gaps do not count: 2 % at each end are left out, and so is 0.
 */
async function brightnessOf(
  files: readonly PictureFile[],
  runner: GdalRunner,
  workDir: string,
): Promise<Result<Brightness, UserError>> {
  const values: Float32Array[] = [];
  for (const [i, { path }] of files.entries()) {
    const sample = join(workDir, `brightness-${String(i)}.bin`);
    const run = await runner.run('gdalwarp', [
      ...['-q', '-overwrite', '-ts', String(SAMPLE_PX), '0', '-r', 'near'],
      ...['-ot', 'Float32', '-of', 'ENVI', path, sample],
    ]);
    if (!run.ok) return run;
    const bytes = readFileSync(sample);
    const all = new Float32Array(new Uint8Array(bytes).buffer);
    values.push(all.filter((value) => value !== 0 && Number.isFinite(value)));
  }
  const sorted = Float32Array.from(values.flatMap((part) => [...part])).sort();
  const at = (share: number): number => sorted[Math.floor(share * (sorted.length - 1))] ?? 0;
  const [darkest, brightest] = [at(CUT_OFF), at(1 - CUT_OFF)];
  return ok([darkest, Math.max(brightest, darkest + 1)]);
}

/** The call of `gdal` that writes `to`: the picture `from` after `change`. */
function changeArguments(
  change: PictureChange,
  from: string,
  to: string,
  [darkest, brightest]: Brightness,
): string[] {
  const raster = (name: string, ...options: string[]): string[] =>
    ['raster', name, '-q', '--overwrite', ...FAST_TIFF].concat(options, from, to);
  switch (change.how) {
    case 'colour-table':
      return raster('color-map', '--add-alpha');
    case 'eight-bits':
      return raster(
        ...(['scale', '--ot', 'Byte', '--input-min', String(darkest)] as const),
        ...['--input-max', String(brightest), '--output-min', '0', '--output-max', '255'],
      );
    case 'pick-bands':
      return [...raster('select'), ...change.bands.map(String)];
  }
}

/**
 * The path of each picture as a build reads it: with colours of 8 bits and bands for red, green, blue and
 * transparency, all on their own cells. The builder lays them over each other in one warp.
 */
export async function plainPictures(
  files: readonly PictureFile[],
  runner: GdalRunner,
  workDir: string,
): Promise<Result<string[], UserError>> {
  const paths: string[] = [];
  const deep = files.filter(({ changes }) => changes.some(({ how }) => how === 'eight-bits'));
  const range = await brightnessOf(deep, runner, workDir);
  if (!range.ok) return range;
  for (const [i, { path, changes }] of files.entries()) {
    let last = path;
    for (const [k, change] of changes.entries()) {
      const made = join(workDir, `picture-${String(i)}-${String(k)}.tif`);
      const run = await runner.run('gdal', changeArguments(change, last, made, range.value));
      if (!run.ok) return run;
      last = made;
    }
    paths.push(last);
  }
  return ok(paths);
}
