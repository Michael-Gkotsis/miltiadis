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
import { brightnessRange, type Brightness } from './colours.ts';
import type { HeightsFile, PictureFile } from './inspect.ts';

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

/** Pixels on the longer side of the copy from which the brightness is read, and of the smallest such copy. */
const SAMPLE_PX = { most: 1024, least: 64 } as const;

/** The colours of a deep picture; a fourth band is its transparency. */
const COLOUR_BANDS = [1, 2, 3] as const;

/** Runs `gdal raster` and gives back the file it wrote. */
async function made(
  runner: GdalRunner,
  args: readonly string[],
  path: string,
): Promise<Result<string, UserError>> {
  const run = await runner.run('gdal', ['raster', ...args]);
  return run.ok ? ok(path) : run;
}

/**
 * The brightness at which deep pictures are cut to 8 bits, one for all of them, so that neighbours match and
 * colours stay as they are. Each is read from a small copy; many pictures get smaller ones.
 */
async function brightnessOf(
  pictures: readonly { readonly path: string; readonly size: readonly [number, number] }[],
  runner: GdalRunner,
  workDir: string,
): Promise<Result<Brightness, UserError>> {
  const samples: Float32Array[] = [];
  const share = Math.floor(SAMPLE_PX.most / Math.ceil(Math.sqrt(pictures.length)));
  const longest = Math.max(SAMPLE_PX.least, share);
  for (const [i, { path, size }] of pictures.entries()) {
    const [across, down] = size;
    const isWide = across >= down;
    const smaller = isWide ? [longest, 0] : [0, longest];
    const sample = join(workDir, `brightness-${String(i)}.bin`);
    const run = await runner.run('gdalwarp', [
      ...['-q', '-overwrite', '-r', 'near', '-dstalpha', '-ot', 'Float32', '-of', 'ENVI'],
      ...(Math.max(across, down) > longest ? ['-ts', ...smaller.map(String)] : []),
      ...[path, sample],
    ]);
    if (!run.ok) return run;
    samples.push(new Float32Array(new Uint8Array(readFileSync(sample)).buffer));
  }
  return ok(brightnessRange(samples));
}

/**
 * The steps that bring the colours of a deep picture to 1 to 255. Gaps that the file marks with a value become
 * transparent first: they would get a colour once the numbers change.
 */
const toEightBits = (from: string, to: string, [darkest, brightest]: Brightness): string[] => [
  ...['pipeline', '-q', 'read', from, '!', 'nodata-to-alpha'],
  ...COLOUR_BANDS.flatMap((band) => [
    ...['!', 'scale', '--band', String(band), '--input-min', String(darkest)],
    ...['--input-max', String(brightest), '--output-min', '1', '--output-max', '255'],
  ]),
  // A number over 255 becomes 255, so ground that shows stays opaque whatever the depth of its band.
  ...['!', 'set-type', '--ot', 'Byte', '!', 'write', '--overwrite', ...FAST_TIFF, to],
];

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
  const deep: { index: number; path: string; size: PictureFile['size'] }[] = [];
  for (const [index, { path, size, changes }] of files.entries()) {
    let last = path;
    for (const change of changes) {
      if (change.how === 'eight-bits') {
        deep.push({ index, path: last, size });
        continue;
      }
      const to = join(workDir, `picture-${String(index)}-${change.how}.tif`);
      const flags = ['-q', '--overwrite', ...FAST_TIFF];
      const run = await made(
        runner,
        change.how === 'colour-table'
          ? ['color-map', ...flags, '--add-alpha', last, to]
          : ['select', ...flags, last, to, ...change.bands.map(String)],
        to,
      );
      if (!run.ok) return run;
      last = run.value;
    }
    paths.push(last);
  }
  if (deep.length === 0) return ok(paths);
  const range = await brightnessOf(deep, runner, workDir);
  if (!range.ok) return range;
  for (const { index, path } of deep) {
    const to = join(workDir, `picture-${String(index)}.tif`);
    const run = await made(runner, toEightBits(path, to, range.value), to);
    if (!run.ok) return run;
    paths[index] = to;
  }
  return ok(paths);
}
