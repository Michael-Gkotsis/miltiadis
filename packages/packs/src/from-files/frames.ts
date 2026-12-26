/**
 * Virtual rasters that stand for a file which GDAL does not read here: first without values, so that the file
 * can be looked at, later on a file of plain values (ADR-0095).
 *
 * @remarks
 * Owns: the text of such a frame, its coordinate system, and the bands that name a plain file.
 * Does not own: what a file holds (`packed-pictures.ts`, `point-files.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import * as z from 'zod/mini';
import type { GdalRunner } from '../gdal/runner.ts';
import { SAYS_HEIGHTS } from './file-facts.ts';
import type { UnusableReason } from './inspect.ts';
import type { FileAnswer } from './planner-files.ts';
import { prjBeside } from './position.ts';

/** Six numbers that turn a column and a row into coordinates, in the order of GDAL. */
export type GeoTransform = readonly [number, number, number, number, number, number];

/** Where a raster lies: its system as WKT or `EPSG:32635`, and the numbers for its pixels. */
export interface Position {
  readonly crs: string | null;
  readonly transform: GeoTransform | null;
}

/** The numbers of each cell in a plain file. */
type CellType = 'Byte' | 'UInt16' | 'Float32';
const CELL_BYTES: Readonly<Record<CellType, number>> = { Byte: 1, UInt16: 2, Float32: 4 };

/** The values of a frame. */
export interface FrameCells {
  readonly size: readonly [number, number];
  readonly type: CellType;
  readonly bands: number;
  /** The band, counted from 1, that is a transparency. */
  readonly transparency?: number | null;
  readonly noData?: number;
}

const Placed = z.object({
  coordinateSystem: z.optional(z.object({ wkt: z.string() })),
  geoTransform: z.optional(
    z.tuple([z.number(), z.number(), z.number(), z.number(), z.number(), z.number()]),
  ),
});

/** The position that GDAL reads from the raster at `path`; null when it cannot read it. */
export async function positionOf(
  path: string,
  runner: GdalRunner,
  format: 'GTiff' | 'VRT',
): Promise<Position | null> {
  const run = await runner.run('gdalinfo', ['-json', ...SAYS_HEIGHTS, '-if', format, path]);
  if (!run.ok) return null;
  const said = Placed.safeParse(JSON.parse(run.value.stdout));
  if (!said.success) return null;
  const wkt = said.data.coordinateSystem?.wkt ?? '';
  return { crs: wkt === '' ? null : wkt, transform: said.data.geoTransform ?? null };
}

const escaped = (text: string): string =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/**
 * The bands of a frame. With `plain`, the name of a file beside it that holds all bands of a cell one after
 * another; GDAL refuses a file that is not there yet.
 */
function bandsOf(
  { size, type, bands, transparency, noData }: FrameCells,
  plain: string | null,
): string[] {
  const bytes = CELL_BYTES[type];
  const kind = plain === null ? '' : ' subClass="VRTRawRasterBand"';
  return Array.from({ length: bands }, (_, i) =>
    [
      `<VRTRasterBand dataType="${type}" band="${String(i + 1)}"${kind}>`,
      ...(transparency === i + 1 ? ['<ColorInterp>Alpha</ColorInterp>'] : []),
      ...(noData === undefined ? [] : [`<NoDataValue>${String(noData)}</NoDataValue>`]),
      ...(plain === null
        ? []
        : [
            `<SourceFilename relativeToVRT="1">${plain}</SourceFilename>`,
            `<ImageOffset>${String(i * bytes)}</ImageOffset>`,
            `<PixelOffset>${String(bands * bytes)}</PixelOffset>`,
            `<LineOffset>${String(bands * bytes * size[0])}</LineOffset>`,
            '<ByteOrder>LSB</ByteOrder>',
          ]),
      '</VRTRasterBand>',
    ].join('\n'),
  );
}

/** The text of a frame; `plain` as for its bands. */
function frameText(
  cells: FrameCells,
  { crs, transform }: Position,
  plain: string | null = null,
): string {
  const [width, height] = cells.size;
  return [
    `<VRTDataset rasterXSize="${String(width)}" rasterYSize="${String(height)}">`,
    ...(crs === null ? [] : [`<SRS>${escaped(crs)}</SRS>`]),
    ...(transform === null ? [] : [`<GeoTransform>${transform.join(', ')}</GeoTransform>`]),
    ...bandsOf(cells, plain),
    '</VRTDataset>',
  ].join('\n');
}

/**
 * Writes a frame without values for the file at `ownPath` into `workDir`. The system is the one of `position`,
 * else the one that the planner said or that lies beside the file.
 *
 * @returns The path of the frame, or why the file cannot be placed.
 */
export async function writeFrame(
  ownPath: string,
  cells: FrameCells,
  position: Position,
  answer: FileAnswer,
  runner: GdalRunner,
  workDir: string,
): Promise<{ readonly path: string } | UnusableReason> {
  if (position.transform === null) return 'no-position';
  const said = position.crs === null ? (answer.crs ?? prjBeside(ownPath)) : null;
  if (position.crs === null && said === null) return 'no-system';
  const path = join(workDir, `${randomUUID().slice(0, 8)}.vrt`);
  writeFileSync(path, frameText(cells, position));
  if (said !== null) {
    const named = await runner.run('gdal', ['raster', 'edit', '-q', '--crs', said, path]);
    if (!named.ok) return 'no-system';
  }
  return { path };
}

/** The plain file that the frame at `path` names once it has values. */
export const plainOf = (path: string): string => path.replace(/\.vrt$/, '.bin');

/** The name of the plain file beside the frame. */
const plainName = (path: string): string => plainOf(path).replace(/^.*[\\/]/, '');

/** Lets the frame at `path` name its plain file. */
export function nameValues(path: string, cells: FrameCells): void {
  const text = readFileSync(path, 'utf8');
  // GDAL may have written the frame again, with the system that the planner said; the bands come last.
  const head = text.slice(0, text.indexOf('<VRTRasterBand'));
  writeFileSync(path, [head, ...bandsOf(cells, plainName(path)), '</VRTDataset>'].join('\n'));
}

/** Writes a frame at `path` for the plain file beside it (`plainOf`). */
export function writeValueFrame(path: string, cells: FrameCells, position: Position): void {
  writeFileSync(path, frameText(cells, position, plainName(path)));
}
