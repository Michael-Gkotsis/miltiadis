/**
 * What the file around a JPEG 2000 codestream says: where the picture lies on the earth and which of its
 * components is its transparency (ISO/IEC 15444-1 annex I, GeoJP2, OGC GMLJP2).
 *
 * @remarks
 * Owns: `openJpeg2000`, the boxes, the position in GML and the small TIFF of GeoJP2, which GDAL reads.
 * Does not own: the codestream (`codestream.ts`) or a position beside the file (`../from-files/`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 */
import { closeSync, fstatSync, openSync, readSync, statSync } from 'node:fs';
import { DataError } from '@miltiadis/domain';
import { openCodestream, type Codestream } from './codestream.ts';

/** The bytes of an open file. */
export interface Bytes {
  readonly length: number;
  /** Exactly `length` bytes from `at`; throws `DataError` when the file is shorter. */
  readonly read: (at: number, length: number) => Buffer;
}

/** Opens the file at `path` for `use`, and closes it. */
export async function withFile<T>(path: string, use: (file: Bytes) => T | Promise<T>): Promise<T> {
  const own = openSync(path, 'r');
  try {
    const { size } = fstatSync(own);
    return await use({
      length: size,
      read: (at, length) => {
        if (at < 0 || at + length > size) {
          throw new DataError('jpeg2000.damaged', {}, { message: 'the file ends too early' });
        }
        const bytes = Buffer.alloc(length);
        if (readSync(own, bytes, 0, length, at) !== length) {
          throw new DataError('jpeg2000.damaged', {}, { message: 'the file ends too early' });
        }
        return bytes;
      },
    });
  } finally {
    closeSync(own);
  }
}

/** Six numbers that turn a column and a row into coordinates, in the order of GDAL. */
export type GeoTransform = readonly [number, number, number, number, number, number];

/** A picture: its codestream and what the file says of it. */
export interface Jpeg2000 {
  readonly codestream: Codestream;
  /** The component, counted from 1, that says where the picture shows nothing; null without one. */
  readonly transparency: number | null;
  /** A TIFF of one pixel whose tags hold the position (GeoJP2). */
  readonly geoTiff: Buffer | null;
  /** The position by its GML: the system as `EPSG:32635`. */
  readonly gml: { readonly crs: string; readonly transform: GeoTransform } | null;
}

/** The first box of a JP2 file, and the start of a codestream without boxes. */
const SIGNATURE = Buffer.from('0000000c6a5020200d0a870a', 'hex');
const BARE = Buffer.from('ff4fff51', 'hex');

/** The box with this identifier holds the TIFF of GeoJP2. */
const GEO_TIFF = Buffer.from('b14bf8bd083d4b43a5ae8cd7d5a6ce03', 'hex');
/** The first bytes of a TIFF. GDAL takes a file by its content, so nothing else may pass for one. */
const TIFF_STARTS = [Buffer.from('49492a00', 'hex'), Buffer.from('4d4d002a', 'hex')];

/** More text or tags than this around a picture is a damaged file. */
const MOST_BOX_BYTES = 16 * 1024 * 1024;
const MOST_BOXES = 10_000;

/** Whether the file at `path` is a JPEG 2000 picture, by its first bytes. A folder is none. */
export function isJpeg2000(path: string): boolean {
  if (statSync(path, { throwIfNoEntry: false })?.isFile() !== true) return false;
  const own = openSync(path, 'r');
  try {
    const start = Buffer.alloc(SIGNATURE.length);
    readSync(own, start, 0, start.length, 0);
    return start.equals(SIGNATURE) || start.subarray(0, BARE.length).equals(BARE);
  } finally {
    closeSync(own);
  }
}

/** A box: its kind and where its content lies. */
interface Box {
  readonly kind: string;
  readonly at: number;
  readonly end: number;
}

/** The boxes from `start` to `end`. */
function* boxesIn(file: Bytes, start: number, end: number): Generator<Box> {
  let at = start;
  for (let count = 0; at + 8 <= end && count < MOST_BOXES; count += 1) {
    const head = file.read(at, 8);
    const stated = head.readUInt32BE();
    // 1 stands for a length of 8 bytes after the kind, 0 for a box that goes to the end.
    const isLong = stated === 1 && at + 16 <= end;
    const length = isLong ? Number(file.read(at + 8, 8).readBigUInt64BE()) : stated || end - at;
    const inside = isLong ? 16 : 8;
    if (length < inside || at + length > end) return;
    yield { kind: head.toString('latin1', 4), at: at + inside, end: at + length };
    at += length;
  }
}

/** The numbers in the text of the element `name` at its place `index`; empty when there are not two. */
function numbersOf(gml: string, name: string, index = 0): number[] {
  const all = [...gml.matchAll(new RegExp(`<(?:\\w+:)?${name}\\b[^>]*>([^<]*)<`, 'g'))];
  const numbers = (all[index]?.[1] ?? '')
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  return numbers.length === 2 && numbers.every(Number.isFinite) ? numbers : [];
}

/** The position in the GML of a GMLJP2 file. */
function positionIn(text: string): Jpeg2000['gml'] {
  const from = text.search(/<(?:\w+:)?RectifiedGrid\b/);
  if (from < 0) return null;
  const rest = text.slice(from);
  const grid = rest.slice(0, rest.search(/<\/(?:\w+:)?RectifiedGrid>/));
  const code = /srsName="[^"]*EPSG[^"\d]*(?:[\d.]*[:/])?(\d{4,6})"/.exec(grid)?.[1];
  const [x, y] = numbersOf(grid, grid.includes('coordinates>') ? 'coordinates' : 'pos');
  const [xc, yc] = numbersOf(grid, 'offsetVector', 0);
  const [xr, yr] = numbersOf(grid, 'offsetVector', 1);
  if (code === undefined || x === undefined || y === undefined) return null;
  if (xc === undefined || yc === undefined || xr === undefined || yr === undefined) return null;
  // The origin is the middle of the first pixel.
  const [left, top] = [x - (xc + xr) / 2, y - (yc + yr) / 2];
  // Columns that run along the second axis: the system names north before east, and so do its numbers.
  const isNorthFirst = xc === 0 && yr === 0;
  return {
    crs: `EPSG:${code}`,
    transform: isNorthFirst ? [top, yc, yr, left, xc, xr] : [left, xc, xr, top, yc, yr],
  };
}

/** The component that the box of channel definitions names as the transparency of the whole picture. */
function transparencyIn(definitions: Buffer): number | null {
  for (let at = 2; at + 6 <= definitions.length; at += 6) {
    if (definitions.readUInt16BE(at + 2) === 1) return definitions.readUInt16BE(at) + 1;
  }
  return null;
}

/** The colours that are red, green and blue, or grey. Others would come out wrong. */
const PLAIN_COLOURS = [16, 17];

/**
 * Reads what `file` says of its picture. Null for a damaged file, or one of a kind that is not read: colours in
 * a table or as brightness and difference, and what `openCodestream` leaves out.
 */
export function openJpeg2000(file: Bytes): Jpeg2000 | null {
  try {
    return read(file);
  } catch (error) {
    if (error instanceof DataError) return null;
    throw error;
  }
}

function read(file: Bytes): Jpeg2000 | null {
  let transparency: number | null = null;
  let geoTiff: Buffer | null = null;
  let gml: Jpeg2000['gml'] = null;
  if (file.read(0, BARE.length).equals(BARE)) {
    const codestream = openCodestream(file, 0, file.length);
    return codestream === null ? null : { codestream, transparency, geoTiff, gml };
  }
  let codestream: Codestream | null = null;
  for (const { kind, at, end } of boxesIn(file, 0, file.length)) {
    if (kind === 'jp2c') {
      codestream ??= openCodestream(file, at, end);
      continue;
    }
    if (end - at > MOST_BOX_BYTES) continue;
    if (kind === 'jp2h') {
      for (const { kind: inner, at: from, end: to } of boxesIn(file, at, end)) {
        if (inner === 'pclr') return null;
        const bytes = file.read(from, to - from);
        if (inner === 'cdef') transparency = transparencyIn(bytes);
        const isNumbered = inner === 'colr' && bytes[0] === 1 && bytes.length >= 7;
        if (isNumbered && !PLAIN_COLOURS.includes(bytes.readUInt32BE(3))) return null;
      }
    } else if (kind === 'uuid' && end - at > GEO_TIFF.length) {
      const bytes = file.read(at, end - at);
      const tiff = bytes.subarray(GEO_TIFF.length);
      const isTiff = TIFF_STARTS.some((start) => tiff.subarray(0, start.length).equals(start));
      if (bytes.subarray(0, GEO_TIFF.length).equals(GEO_TIFF) && isTiff) geoTiff = tiff;
    } else if (kind === 'asoc' || kind === 'xml ') {
      gml ??= positionIn(file.read(at, end - at).toString('utf8'));
    }
  }
  return codestream === null ? null : { codestream, transparency, geoTiff, gml };
}
