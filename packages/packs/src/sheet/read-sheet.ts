/**
 * Reads the picture of a map sheet: its size, its colours and where it lies when it says so (M15-T04).
 *
 * @remarks
 * Owns: `readSheet`, and `writeSheetView`, the tiles from which the window shows a sheet.
 * Does not own: what a file is (`recognise.ts`), drawing a PDF (the application's hidden window, which gives
 * the parts of a page) or placing the sheet (`build-sheet.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * SECURITY: GDAL may open a file with the one reader of its format only (`-if`).
 */
import { rmSync, writeFileSync } from 'node:fs';
import { copyFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { DataError, err, ok, SHEET_MAX_PX, type Result, type UserError } from '@miltiadis/domain';
import * as z from 'zod/mini';
import { plainPictures } from '../from-files/gather-rasters.ts';
import { pictureChanges, type Box, type PictureFile } from '../from-files/inspect.ts';
import type { GdalRunner } from '../gdal/runner.ts';
import { SHEET_DRIVERS, type SheetFormat } from './recognise.ts';
import { sheetVrt, type SheetPart, type Srs, type TiePoint } from './sheet-files.ts';

/** Where a file says that it lies. */
export type OwnPlace =
  /** In a coordinate system that it names. */
  | {
      readonly by: 'file';
      readonly crs: string;
      /** That system in full, and which of its axes a column and a row of the picture follow. */
      readonly srs: Srs;
      readonly box: Box;
      /** Its corners from the upper left one round, longitude and latitude on WGS 84. */
      readonly corners: readonly (readonly [number, number])[];
      /** From pixels to that system, as GDAL writes it. */
      readonly geoTransform: readonly number[];
    }
  /** With numbers, as from a world file, but without naming their system. The corners of the sheet. */
  | { readonly by: 'world-file'; readonly corners: readonly TiePoint[] };

/** The picture of a sheet, ready to be placed. */
export interface SheetPicture {
  readonly size: readonly [number, number];
  /** Its parts, each with 8 bits for red, green and blue, and for transparency when it has some. */
  readonly parts: readonly SheetPart[];
  readonly hasAlpha: boolean;
  readonly own: OwnPlace | null;
}

/** The most pixels of a sheet that is placed by points: 400 megapixels, an A0 scan at 400 dpi. */
export const MOST_PIXELS = 400_000_000;

const Point = z.tuple([z.number(), z.number()]);
const Info = z.object({
  size: Point,
  coordinateSystem: z.optional(
    z.object({ wkt: z.string(), dataAxisToSRSAxisMapping: z.optional(z.array(z.number())) }),
  ),
  geoTransform: z.optional(z.array(z.number())),
  wgs84Extent: z.optional(z.object({ coordinates: z.array(z.array(Point)) })),
  bands: z
    .array(
      z.object({
        type: z.string(),
        colorInterpretation: z.optional(z.string()),
        description: z.optional(z.string()),
      }),
    )
    .check(z.minLength(1)),
});

const invalid = (field: string): Result<never, DataError> =>
  err(new DataError('sheet.unusable', { field }));

/** The name of a coordinate system: the first quoted text of its WKT. */
const crsName = (wkt: string): string => (/\["([^"]*)"/.exec(wkt)?.[1] ?? '').slice(0, 200);

function ownPlace(info: z.infer<typeof Info>): OwnPlace | null {
  const { size, coordinateSystem, geoTransform, wgs84Extent } = info;
  if (geoTransform?.length !== 6) return null;
  const [x0 = 0, xc = 0, xr = 0, y0 = 0, yc = 0, yr = 0] = geoTransform;
  const wkt = coordinateSystem?.wkt ?? '';
  const ring = wgs84Extent?.coordinates[0]?.slice(0, 4);
  if (wkt !== '' && ring?.length === 4) {
    const [xs, ys] = [ring.map(([x]) => x), ring.map(([, y]) => y)];
    const box: Box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    // GDAL walks round the picture by its lower left corner.
    const [topLeft, bottomLeft, bottomRight, topRight] = ring;
    if (topLeft === undefined || bottomLeft === undefined) return null;
    if (bottomRight === undefined || topRight === undefined) return null;
    const corners = [topLeft, topRight, bottomRight, bottomLeft];
    const axes = (coordinateSystem?.dataAxisToSRSAxisMapping ?? [1, 2]).join(',');
    return { by: 'file', crs: crsName(wkt), srs: { wkt, axes }, box, corners, geoTransform };
  }
  const [width, height] = size;
  const corners = [
    [0, 0],
    [width, 0],
    [width, height],
    [0, height],
  ] as const;
  return {
    by: 'world-file',
    corners: corners.map(([x, y]) => ({
      sheet: [x, y],
      ground: [x0 + xc * x + xr * y, y0 + yc * x + yr * y],
    })),
  };
}

/** The picture in `path` with 8 bits a colour; `isWhole` when its numbers use all 16 bits, as those of scanners do. */
async function inEightBits(
  path: string,
  driver: string | null,
  isWhole: boolean,
  runner: GdalRunner,
  workDir: string,
): Promise<Result<string, UserError>> {
  const to = join(workDir, 'eight-bits.tif');
  const reader = driver === null ? [] : ['--input-format', driver];
  const range = isWhole ? ['--input-min', '0', '--input-max', '65535'] : [];
  const run = await runner.run('gdal', [
    ...['raster', 'pipeline', '-q', 'read', ...reader, path, '!', 'scale', ...range],
    ...['--output-min', '0', '--output-max', '255', '!', 'set-type', '--ot', 'Byte'],
    ...['!', 'write', '--overwrite', to],
  ]);
  return run.ok ? ok(to) : run;
}

/** Reads the picture in `path`, which is of `format`; copies that it needs go into `workDir`. */
export async function readSheet(
  path: string,
  format: Exclude<SheetFormat, 'pdf'>,
  runner: GdalRunner,
  workDir: string,
): Promise<Result<SheetPicture, UserError | DataError>> {
  const run = await runner.run('gdalinfo', ['-json', '-if', SHEET_DRIVERS[format], path]);
  if (!run.ok) return run.error.code === 'pack.gdal-failed' ? invalid('file') : run;
  let info: z.infer<typeof Info>;
  try {
    const parsed = Info.safeParse(JSON.parse(run.value.stdout));
    if (!parsed.success) return invalid('file');
    info = parsed.data;
  } catch {
    return invalid('file');
  }
  const { size, bands } = info;
  const [width, height] = size;
  const own = ownPlace(info);
  const isHuge = Math.max(width, height) > SHEET_MAX_PX || width * height > MOST_PIXELS;
  if (isHuge && own?.by !== 'file') return invalid('size');
  const [, , turnX = 0, , turnY = 0] = own?.by === 'file' ? own.geoTransform : [];
  const file: PictureFile = {
    kind: 'picture',
    path,
    shownName: '',
    crs: '',
    cellMm: 1,
    box: [0, 0, 0, 0],
    corners: [],
    size,
    isStraight: turnX === 0 && turnY === 0,
    changes: pictureChanges(bands),
  };
  // A picture of the ground is stretched to what it shows. A sheet without a place is drawn or scanned, and
  // keeps its colours: white paper has to stay white.
  const isDeep = own?.by !== 'file' && file.changes.some(({ how }) => how === 'eight-bits');
  const changes = isDeep ? file.changes.filter(({ how }) => how !== 'eight-bits') : file.changes;
  const plain = await plainPictures([{ ...file, changes }], runner, workDir);
  if (!plain.ok) return plain;
  let [picture = path] = plain.value;
  if (isDeep) {
    const reader = picture === path ? SHEET_DRIVERS[format] : null;
    const isWhole = bands[0]?.type === 'UInt16';
    const shallow = await inEightBits(picture, reader, isWhole, runner, workDir);
    if (!shallow.ok) return shallow;
    picture = shallow.value;
  }
  const driver = picture === path ? SHEET_DRIVERS[format] : null;
  if (driver !== null && path.includes('?')) {
    // Where the driver of a part is named, GDAL takes the path to end at a question mark.
    picture = join(workDir, 'sheet');
    await copyFile(path, picture);
  }
  const hasAlpha =
    changes.some(({ how }) => how !== 'pick-bands') ||
    bands.some(({ colorInterpretation }) => colorInterpretation === 'Alpha');
  return ok({ size, parts: [{ path: picture, driver, x: 0, y: 0, width, height }], hasAlpha, own });
}

/** The edge of a tile of the view, in pixels. */
export const VIEW_TILE_PX = 512;
/** A set of map tiles is only looked at as a whole; its own zooms may go on for many more. */
const MOST_VIEW_ZOOM = 7;

/** How many times the sheet is halved until it fits into one tile of the view. */
export const viewZooms = ([width, height]: readonly [number, number]): number =>
  Math.max(0, Math.ceil(Math.log2(Math.max(width, height) / VIEW_TILE_PX)));

/**
 * Cuts the sheet into `<folder>/<z>/<x>/<y>.webp`, from the upper left corner. Zoom 0 is one tile with the
 * whole sheet, and each further one is twice as large, up to the sheet itself. Gives the last zoom.
 */
export async function writeSheetView(
  { size, parts, hasAlpha }: SheetPicture,
  folder: string,
  runner: GdalRunner,
  workDir: string,
): Promise<Result<number, UserError>> {
  rmSync(folder, { recursive: true, force: true });
  const whole = join(workDir, 'view.vrt');
  writeFileSync(whole, sheetVrt({ size, parts, hasAlpha, alphaPath: null, place: null }));
  const last = Math.min(viewZooms(size), MOST_VIEW_ZOOM);
  const cores = String(availableParallelism());
  const run = await runner.run('gdal', [
    ...['raster', 'tile', '--quiet', '--tiling-scheme', 'raster', '--convention', 'xyz'],
    ...['--min-zoom', '0', '--max-zoom', String(last), '--tile-size', String(VIEW_TILE_PX)],
    ...['--output-format', 'WEBP', '--co', 'QUALITY=90', '--resampling', 'average'],
    ...['--webviewer', 'none', '--num-threads', cores, whole, folder],
  ]);
  return run.ok ? ok(last) : run;
}
