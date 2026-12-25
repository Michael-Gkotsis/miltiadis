/**
 * Pictures that GDAL does not read here: JPEG 2000. They are unpacked into plain pixels, of which GDAL reads all
 * that follows (ADR-0095).
 *
 * @remarks
 * Owns: the frame of such a picture, a virtual raster whose pixels come later; where
 * the picture lies; which of its tiles a pack needs, and unpacking them.
 * Does not own: what the file says (`../jpeg2000/`), its decoder (`../decoders.ts`) or the pack.
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * Looking at a file unpacks nothing, so a folder of large pictures is listed at once.
 */
import {
  closeSync,
  ftruncateSync,
  openSync,
  readdirSync,
  readFileSync,
  writeFileSync,
  writeSync,
} from 'node:fs';
import { randomUUID } from 'node:crypto';
import { basename, dirname, join } from 'node:path';
import { setImmediate as afterMessages } from 'node:timers/promises';
import { DataError, err, ok, UserError, type Result } from '@miltiadis/domain';
import * as z from 'zod/mini';
import { openDecoders } from '../decoders.ts';
import { stemOf } from '../file-names.ts';
import type { GdalRunner } from '../gdal/runner.ts';
import {
  isJpeg2000,
  openJpeg2000,
  withFile,
  type GeoTransform,
  type Jpeg2000,
} from '../jpeg2000/boxes.ts';
import { tileOf, type Tile } from '../jpeg2000/codestream.ts';
import type { BuildContext } from '../pipeline.ts';
import type { Box, PictureFile, UnusableReason } from './inspect.ts';
import type { FileAnswer, PlannerFile } from './planner-files.ts';
import { prjBeside } from './position.ts';

/** Whether the pixels of the file at `path` have to be unpacked before GDAL can read them. */
export const isPackedPicture = isJpeg2000;

/** The file of plain pixels of the frame at `path`. */
const pixelsOf = (path: string): string => path.replace(/\.vrt$/, '.bin');

/**
 * The most samples of one tile. The decoder needs 12 bytes for each, and has 2 GB: about 50 million pixels in
 * colour. A picture without tiles counts as one.
 */
const MOST_TILE_SAMPLES = 150_000_000;

/** Where a picture lies: the system, as GDAL takes it, and the numbers for its pixels. */
interface Position {
  readonly crs: string | null;
  readonly transform: GeoTransform | null;
}

const Placed = z.object({
  coordinateSystem: z.optional(z.object({ wkt: z.string() })),
  geoTransform: z.optional(
    z.tuple([z.number(), z.number(), z.number(), z.number(), z.number(), z.number()]),
  ),
});

/** The position in the small TIFF of GeoJP2. */
async function positionInTiff(
  tiff: Buffer,
  runner: GdalRunner,
  workDir: string,
): Promise<Position | null> {
  const path = join(workDir, `${randomUUID().slice(0, 8)}.tif`);
  writeFileSync(path, tiff);
  const run = await runner.run('gdalinfo', ['-json', '-if', 'GTiff', path]);
  if (!run.ok) return null;
  const said = Placed.safeParse(JSON.parse(run.value.stdout));
  if (!said.success || said.data.geoTransform === undefined) return null;
  const wkt = said.data.coordinateSystem?.wkt ?? '';
  return { crs: wkt === '' ? null : wkt, transform: said.data.geoTransform };
}

/** The numbers of the world file beside `path`, or null: six lines, the last two the middle of a pixel. */
function worldFileOf(path: string): GeoTransform | null {
  const names = ['j2w', 'jp2w', 'wld'].map((ending) => `${stemOf(path)}.${ending}`.toLowerCase());
  const found = readdirSync(dirname(path)).find((name) => names.includes(name.toLowerCase()));
  if (found === undefined) return null;
  const text = readFileSync(join(dirname(path), found), 'latin1').trim();
  const [xc = NaN, yc = NaN, xr = NaN, yr = NaN, x = NaN, y = NaN] = text.split(/\s+/).map(Number);
  const transform = [x - (xc + xr) / 2, xc, xr, y - (yc + yr) / 2, yc, yr] as const;
  return transform.every(Number.isFinite) ? transform : null;
}

const escaped = (text: string): string =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** The virtual raster of a picture without its pixels: bands that name no file. */
function frameText(
  [width, height]: readonly [number, number],
  bands: readonly string[],
  crs: string | null,
  transform: GeoTransform,
): string {
  return [
    `<VRTDataset rasterXSize="${String(width)}" rasterYSize="${String(height)}">`,
    ...(crs === null ? [] : [`<SRS>${escaped(crs)}</SRS>`]),
    `<GeoTransform>${transform.join(', ')}</GeoTransform>`,
    ...bands,
    '</VRTDataset>',
  ].join('\n');
}

/**
 * The bands of `picture` for a virtual raster. With `pixels`, the name of a file beside it that holds all the
 * components of a pixel one after another; GDAL refuses a file that is not there yet.
 */
function bandsOf({ codestream, transparency }: Jpeg2000, pixels: string | null): string[] {
  const { components, depth, size } = codestream;
  const bytes = bytesOf(depth);
  const step = components * bytes;
  return Array.from({ length: components }, (_, i) =>
    [
      `<VRTRasterBand dataType="${bytes === 1 ? 'Byte' : 'UInt16'}" band="${String(i + 1)}"${pixels === null ? '' : ' subClass="VRTRawRasterBand"'}>`,
      ...(transparency === i + 1 ? ['<ColorInterp>Alpha</ColorInterp>'] : []),
      ...(pixels === null
        ? []
        : [
            `<SourceFilename relativeToVRT="1">${pixels}</SourceFilename>`,
            `<ImageOffset>${String(i * bytes)}</ImageOffset>`,
            `<PixelOffset>${String(step)}</PixelOffset>`,
            `<LineOffset>${String(step * size[0])}</LineOffset>`,
            '<ByteOrder>LSB</ByteOrder>',
          ]),
      '</VRTRasterBand>',
    ].join('\n'),
  );
}

/** Lets the frame at `path` name the file of its pixels. */
function namePixels(path: string, picture: Jpeg2000): void {
  const text = readFileSync(path, 'utf8');
  // GDAL may have written the frame again, with the system that the planner said; the bands come last.
  const head = text.slice(0, text.indexOf('<VRTRasterBand'));
  const bands = bandsOf(picture, basename(pixelsOf(path)));
  writeFileSync(path, [head, ...bands, '</VRTDataset>'].join('\n'));
}

const bytesOf = (depth: number): 1 | 2 => (depth === 8 ? 1 : 2);

/**
 * The file as GDAL can look at it: `path` is a frame in `workDir` without pixels, `ownPath` the planner's file.
 * Or the reason why the picture cannot be used.
 */
export async function framePacked(
  file: PlannerFile,
  answer: FileAnswer,
  runner: GdalRunner,
  workDir: string,
): Promise<PlannerFile | UnusableReason> {
  const picture = await withFile(file.path, openJpeg2000);
  if (picture === null) return 'unreadable';
  const { codestream, geoTiff, gml } = picture;
  const { size, components, tiles } = codestream;
  if (tiles.some(({ width, height }) => width * height * components > MOST_TILE_SAMPLES)) {
    return 'one-piece';
  }
  const own = geoTiff === null ? null : await positionInTiff(geoTiff, runner, workDir);
  const position: Position = own ?? gml ?? { crs: null, transform: worldFileOf(file.path) };
  const { transform } = position;
  if (transform === null) return 'no-position';
  const said = position.crs === null ? (answer.crs ?? prjBeside(file.path)) : null;
  if (position.crs === null && said === null) return 'no-system';
  const path = join(workDir, `${randomUUID().slice(0, 8)}.vrt`);
  writeFileSync(path, frameText(size, bandsOf(picture, null), position.crs, transform));
  if (said !== null) {
    const named = await runner.run('gdal', ['raster', 'edit', '-q', '--crs', said, path]);
    if (!named.ok) return 'no-system';
  }
  return { ...file, path, ownPath: file.path, isPacked: true };
}

/** Whether `tile` of a picture of `size` with these corners may show ground in `area`. */
function isNeeded(
  tile: Tile,
  { size: [width, height], corners, box }: Pick<PictureFile, 'size' | 'corners' | 'box'>,
  area: Box,
): boolean {
  const [first = [0, 0], below = first, across = first, right = first] = corners;
  const at = (column: number, row: number, axis: 0 | 1): number => {
    const [u, v] = [column / width, row / height];
    const top = first[axis] * (1 - u) + right[axis] * u;
    return top * (1 - v) + (below[axis] * (1 - u) + across[axis] * u) * v;
  };
  return ([0, 1] as const).every((axis) => {
    const values = [tile.x, tile.x + tile.width].flatMap((column) =>
      [tile.y, tile.y + tile.height].map((row) => at(column, row, axis)),
    );
    const [low, high] = [Math.min(...values), Math.max(...values)];
    // Between the corners the lines of a map are curves in degrees, by far less than this.
    const spare = Math.max((high - low) / 2, (box[(axis + 2) as 2 | 3] - box[axis]) / 100);
    return low - spare < area[(axis + 2) as 2 | 3] && high + spare > area[axis];
  });
}

/** Unpacks the tiles of `file` that lie in `area` into the pixels of its frame; the others stay empty. */
async function unpack(
  file: PictureFile,
  area: Box,
  { decodersFile, signal }: Pick<BuildContext, 'decodersFile' | 'signal'>,
): Promise<Result<null, UserError | DataError>> {
  const damaged = (): Result<never, DataError> => {
    const message = `${file.shownName} is damaged or needs too much memory`;
    return err(new DataError('pack.input-invalid', { field: 'imagery' }, { message }));
  };
  const decoders = await openDecoders(decodersFile);
  return withFile(file.ownPath ?? file.path, async (bytes) => {
    const picture = openJpeg2000(bytes);
    if (picture === null) return damaged();
    const { codestream } = picture;
    const { components, depth, tiles } = codestream;
    const width = codestream.size[0];
    const step = components * bytesOf(depth);
    const pixels = openSync(pixelsOf(file.path), 'w');
    try {
      // Without tiles that are left out, the file still has every pixel that GDAL asks for.
      ftruncateSync(pixels, width * codestream.size[1] * step);
      for (const tile of tiles.filter((one) => isNeeded(one, file, area))) {
        // Lets a stop come in: decoding answers nothing.
        await afterMessages();
        if (signal?.aborted === true) return err(new UserError('pack.cancelled'));
        const samples =
          tile.parts.length === 0
            ? null
            : decoders.jpeg2000Tile(
                tileOf(bytes, codestream, tile),
                components,
                bytesOf(depth),
                tile.width * tile.height,
              );
        if (samples === null) return damaged();
        const line = tile.width * step;
        for (let row = 0; row < tile.height; row += 1) {
          const to = ((tile.y + row) * width + tile.x) * step;
          writeSync(pixels, samples, row * line, line, to);
        }
      }
    } finally {
      closeSync(pixels);
    }
    namePixels(file.path, picture);
    return ok(null);
  });
}

/** Gives the packed pictures of `files` their pixels, as far as a pack of `area` needs them. */
export async function unpackPictures(
  files: readonly PictureFile[],
  area: Box,
  context: Pick<BuildContext, 'decodersFile' | 'signal'>,
): Promise<Result<null, UserError | DataError>> {
  for (const file of files) {
    if (file.isPacked !== true) continue;
    const done = await unpack(file, area, context);
    if (!done.ok) return done;
  }
  return ok(null);
}
