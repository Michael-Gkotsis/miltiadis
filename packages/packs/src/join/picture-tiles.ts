/**
 * Tiles of photos of several packs laid together (M16 plan T10).
 *
 * @remarks
 * Owns: `laidTogether`: the tiles at a border, decoded, laid on the ground of each pack and encoded again.
 * Does not own: laying pixels (`@miltiadis/domain/tiles`), which tiles need it (`join-archives.ts`) or the
 * archive.
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * GDAL decodes and encodes, and it takes a moment to start. So the tiles go through it as one tall picture,
 * and the runner is called three times for each sheet of tiles instead of for each tile.
 *
 * SECURITY: the bytes of a tile come from another person's machine. One that is no picture by its signature and
 * length, or that is a list of other files, is a `DataError` before GDAL sees it. The GDAL that reads the others
 * knows no format but pictures and the sheet that is written here.
 * Test: `picture-tiles.test.ts`.
 */
import {
  closeSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { DataError, ok, type Result, type UserError } from '@miltiadis/domain';
import { layPixels, type Convex } from '@miltiadis/domain/tiles';
import { saysOthers } from '../gdal/names-others.ts';
import { formatsBut, type GdalRunner } from '../gdal/runner.ts';
import { tileFiles } from '../raster/imagery-pack.ts';
import { mercatorBounds } from '../raster/mercator.ts';
import { FORMATS, TILE_PX, type ImageryFormat } from '../raster/tile-archive.ts';

const SIDE = TILE_PX;
const TILE_PIXELS = SIDE * SIDE;

/** What one pack gives to a tile. */
export interface PicturePart {
  readonly bytes: Uint8Array;
  /** How many zooms coarser its tile is, and which part of it is meant, eastward and southward. */
  readonly depth: number;
  readonly place: readonly [column: number, row: number];
  readonly areas: readonly Convex[] | null;
}

/** The most tiles on one sheet: 64 MiB of pixels. No sheet is taller than the world at the first zoom. */
export const SHEET_TILES = 256;

/** The sheet, the pictures on it, and the pixels that come out. */
const NEEDED_FORMATS = ['VRT', 'PNG', 'JPEG', 'WEBP', 'ENVI'];
const PNG_SIGNATURE = '\u0089PNG\r\n\u001a\n';

const noPicture = (): DataError =>
  new DataError('pack.input-invalid', { field: 'imagery' }, { message: 'a tile is no picture' });

/** The bands of an encoded picture, as GDAL reads them: grey, a table of colours, or red, green and blue. */
function bandsOf(bytes: Uint8Array): 'grey' | 'grey-alpha' | 'table' | 'rgb' | 'rgba' {
  const text = (from: number, to: number): string =>
    String.fromCharCode(...bytes.subarray(from, to));
  if (saysOthers(bytes)) throw noPicture();
  if (text(0, 8) === PNG_SIGNATURE) {
    const kinds = { 0: 'grey', 2: 'rgb', 3: 'table', 4: 'grey-alpha', 6: 'rgba' } as const;
    const kind = kinds[bytes[25] as keyof typeof kinds] as (typeof kinds)[0] | undefined;
    if (kind !== undefined) return kind;
  }
  const riffBytes = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  // The length counts what follows it; a chunk of an odd length may lack its last, empty byte.
  const isWhole =
    bytes.length > 12 && Math.abs(riffBytes.getUint32(4, true) + 8 - bytes.length) < 2;
  if (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP' && isWhole) {
    const chunk = text(12, 16);
    if (chunk === 'VP8 ') return 'rgb';
    if (chunk === 'VP8X') return ((bytes[20] ?? 0) & 0x10) === 0 ? 'rgb' : 'rgba';
    if (chunk === 'VP8L') return ((bytes[24] ?? 0) & 0x10) === 0 ? 'rgb' : 'rgba';
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    // The components are named in the start of the frame; other parts are stepped over by their length.
    for (let at = 2; at + 9 < bytes.length;) {
      const kind = bytes[at + 1] ?? 0;
      if (kind >= 0xc0 && kind <= 0xc3) return bytes[at + 9] === 1 ? 'grey' : 'rgb';
      at += 2 + ((bytes[at + 2] ?? 0) << 8) + (bytes[at + 3] ?? 0);
    }
  }
  throw noPicture();
}

/** One picture of all `parts`, one below the other, in the four bands of `band`. */
function sheetXml(parts: readonly PicturePart[]): string {
  const kinds = parts.map(({ bytes }) => bandsOf(bytes));
  const bands = ['Red', 'Green', 'Blue', 'Alpha'].map((colour, band) => {
    const sources = parts.map(({ depth, place }, i) => {
      const kind = kinds[i] ?? 'rgb';
      const side = SIDE / 2 ** depth;
      const own = kind === 'rgb' || kind === 'rgba' ? band + 1 : 1;
      const isNoAlpha = band === 3 && (kind === 'rgb' || kind === 'grey');
      const source = isNoAlpha ? 1 : kind === 'grey-alpha' && band === 3 ? 2 : own;
      const change = isNoAlpha
        ? '<ScaleOffset>255</ScaleOffset><ScaleRatio>0</ScaleRatio>'
        : kind === 'table'
          ? `<ColorTableComponent>${String(band + 1)}</ColorTableComponent>`
          : '';
      const from = `xOff="${String(place[0] * side)}" yOff="${String(place[1] * side)}" xSize="${String(side)}" ySize="${String(side)}"`;
      const to = `xOff="0" yOff="${String(i * SIDE)}" xSize="${String(SIDE)}" ySize="${String(SIDE)}"`;
      return `<ComplexSource resampling="nearest"><SourceFilename relativeToVRT="1">tile-${String(i)}</SourceFilename><SourceBand>${String(source)}</SourceBand><SrcRect ${from}/><DstRect ${to}/>${change}</ComplexSource>`;
    });
    return `<VRTRasterBand dataType="Byte" band="${String(band + 1)}"><ColorInterp>${colour}</ColorInterp>${sources.join('')}</VRTRasterBand>`;
  });
  return `<VRTDataset rasterXSize="${String(SIDE)}" rasterYSize="${String(SIDE * parts.length)}">${bands.join('')}</VRTDataset>`;
}

/** The pixels of `parts`, one tile after the other. */
async function decoded(
  parts: readonly PicturePart[],
  runner: GdalRunner,
  folder: string,
): Promise<Result<string, UserError>> {
  const pixels = join(folder, 'sheet.bin');
  parts.forEach(({ bytes }, i) => {
    writeFileSync(join(folder, `tile-${String(i)}`), bytes);
  });
  writeFileSync(join(folder, 'sheet.vrt'), sheetXml(parts));
  const others = await formatsBut(NEEDED_FORMATS, runner);
  if (!others.ok) return others;
  const run = await runner.run(
    'gdal',
    [
      ...['raster', 'convert', '--quiet', '--overwrite', '--of', 'ENVI', '--co', 'INTERLEAVE=BIP'],
      ...[join(folder, 'sheet.vrt'), pixels],
    ],
    others.value,
  );
  return run.ok ? ok(pixels) : run;
}

/**
 * The tiles that `tiles` make, each of its parts from the lowest to the highest, encoded as `format`; null
 * for one without a pixel. At most `SHEET_TILES` tiles.
 */
export async function laidTogether(
  tiles: readonly (readonly PicturePart[])[],
  { format, isExact }: { readonly format: ImageryFormat; readonly isExact: boolean },
  runner: GdalRunner,
  workDir: string,
): Promise<Result<readonly (Uint8Array | null)[], UserError>> {
  const folder = join(workDir, 'photo-tiles');
  const cut = join(folder, 'cut');
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  try {
    const parts = await decoded(tiles.flat(), runner, folder);
    if (!parts.ok) return parts;
    const laid = join(folder, 'laid.bin');
    const [from, to] = [openSync(parts.value, 'r'), openSync(laid, 'w')];
    try {
      let next = 0;
      for (const tile of tiles) {
        const out = new Uint32Array(TILE_PIXELS);
        for (const { areas } of tile) {
          const pixels = new Uint32Array(TILE_PIXELS);
          readSync(from, new Uint8Array(pixels.buffer), 0, TILE_PIXELS * 4, next * TILE_PIXELS * 4);
          layPixels(out, pixels, SIDE, areas);
          next += 1;
        }
        writeFileSync(to, new Uint8Array(out.buffer));
      }
    } finally {
      closeSync(from);
      closeSync(to);
    }
    const lines = String(SIDE * tiles.length);
    writeFileSync(
      join(folder, 'laid.hdr'),
      ['ENVI', `samples = ${String(SIDE)}`, `lines = ${lines}`, 'bands = 4', 'data type = 1']
        .concat('interleave = bip', 'byte order = 0', '')
        .join('\n'),
    );
    // As the first column of the tiles at the zoom that has room for them all, where GDAL cuts it again.
    const z = Math.ceil(Math.log2(SHEET_TILES));
    const bounds = mercatorBounds({ z, minX: 0, maxX: 0, minY: 0, maxY: tiles.length - 1 });
    const { driver, extension } = FORMATS[format];
    const colours = ['red', 'green', 'blue', 'alpha'].flatMap((name, i) => [
      '--color-interpretation',
      `${String(i + 1)}=${name}`,
    ]);
    const run = await runner.run('gdal', [
      ...['raster', 'pipeline', '--quiet', '!', 'read', laid],
      ...['!', 'edit', '--crs', 'EPSG:3857', '--bbox', bounds.join(','), ...colours],
      ...['!', 'tile', '--tiling-scheme', 'WebMercatorQuad', '--convention', 'xyz'],
      ...['--min-zoom', String(z), '--max-zoom', String(z), '--tile-size', String(SIDE)],
      ...['--output-format', driver, '--resampling', 'near', '--skip-blank', '--webviewer', 'none'],
      ...(isExact && format === 'webp' ? ['--co', 'LOSSLESS=YES'] : []),
      ...['--num-threads', String(availableParallelism()), cut],
    ]);
    if (!run.ok) return run;
    const made = new Map(tileFiles(cut, extension).map(({ path }) => [path, readFileSync(path)]));
    return ok(
      tiles.map((_, y) => made.get(join(cut, String(z), '0', `${String(y)}.${extension}`)) ?? null),
    );
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
