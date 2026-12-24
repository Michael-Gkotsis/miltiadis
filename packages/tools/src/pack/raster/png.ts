/**
 * The PNG of an elevation tile: the encoder of the builder, and the decoder with which a pack is read
 * back (M1 plan 4.9, 3.3).
 *
 * @remarks
 * Owns: 8-bit RGB PNG without interlacing: the chunks, their CRC and the row filters.
 * Does not own: what the three bytes of a pixel mean (`terrarium.ts`) or PNG of any other kind.
 * Runs in: Node 24 and 26 only.
 *
 * DETERMINISM: the "up" filter on every row and one zlib stream of the `DeflatePort`; no time and no
 * text chunk. Test: `../raster.test.ts`.
 *
 * SECURITY: the decoder reads tiles of a pack that may come from another machine (`pack verify`): a
 * chunk that leaves the file, a wrong CRC and an image of another size are refused, and the inflated
 * data is held to the size the header gives.
 */
import { crc32, inflateSync } from 'node:zlib';
import { DataError, type DeflatePort } from '@miltiadis/domain';

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Bytes of one pixel: red, green and blue. */
const PIXEL = 3;

/** The largest edge the decoder takes; a tile of a pack is 512 pixels. */
const MAX_EDGE = 4096;

/** Decoded pixels, 3 bytes each, row after row from the top. */
export interface RgbImage {
  readonly width: number;
  readonly height: number;
  readonly rgb: Uint8Array;
}

/** A chunk: its length, its type, its data and the CRC of type and data. */
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i += 1) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/**
 * The PNG of an image.
 *
 * @param image - `rgb` holds `width * height * 3` bytes.
 */
export async function encodePng(image: RgbImage, deflate: DeflatePort): Promise<Uint8Array> {
  const { width, height, rgb } = image;
  const row = width * PIXEL;
  // Each row is its filter byte and then its bytes minus those of the row above.
  const filtered = new Uint8Array((row + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const at = y * (row + 1);
    const start = y * row;
    filtered[at] = 2;
    // The first row has nothing above it: its bytes are stored as they are.
    if (y === 0) filtered.set(rgb.subarray(0, row), 1);
    else {
      for (let x = 0; x < row; x += 1) {
        // SAFETY: both indexes lie in the array, so `?? 0` never applies.
        filtered[at + 1 + x] = (rgb[start + x] ?? 0) - (rgb[start - row + x] ?? 0);
      }
    }
  }
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([8, 2, 0, 0, 0], 8); // 8 bits, RGB, deflate, filter method 0, no interlace
  const parts = [
    new Uint8Array(SIGNATURE),
    chunk('IHDR', header),
    chunk('IDAT', await deflate.zlib(filtered)),
    chunk('IEND', new Uint8Array(0)),
  ];
  return new Uint8Array(Buffer.concat(parts));
}

/**
 * Refuses bytes that are not a tile PNG.
 *
 * @throws DataError `pack.png-invalid`, always.
 */
function refuse(message: string): never {
  throw new DataError('pack.png-invalid', {}, { message: `PNG: ${message}` });
}

/** The byte that filter `type` predicts from the byte left, above and above left. */
function predict(type: number, left: number, above: number, corner: number): number {
  if (type === 1) return left;
  if (type === 2) return above;
  if (type === 3) return (left + above) >> 1;
  if (type !== 4) return 0;
  const p = left + above - corner;
  const a = Math.abs(p - left);
  const b = Math.abs(p - above);
  const c = Math.abs(p - corner);
  return a <= b && a <= c ? left : b <= c ? above : corner;
}

/** Takes the filter off one row: `from` holds its bytes, `rgb` the rows above it, up to `start`. */
function unfilter(
  type: number,
  from: Uint8Array,
  rgb: Uint8Array,
  start: number,
  row: number,
): void {
  // Our own tiles use "up" on every row, and a tile has 786,432 bytes: that one is a plain loop.
  if (type === 2 && start > 0) {
    for (let x = 0; x < row; x += 1) {
      // SAFETY: both indexes lie in their arrays, so `?? 0` never applies.
      rgb[start + x] = (from[x] ?? 0) + (rgb[start + x - row] ?? 0);
    }
    return;
  }
  for (let x = 0; x < row; x += 1) {
    const left = x < PIXEL ? 0 : (rgb[start + x - PIXEL] ?? 0);
    const above = start === 0 ? 0 : (rgb[start + x - row] ?? 0);
    const corner = start === 0 || x < PIXEL ? 0 : (rgb[start + x - row - PIXEL] ?? 0);
    rgb[start + x] = (from[x] ?? 0) + predict(type, left, above, corner);
  }
}

/**
 * The pixels of an 8-bit RGB PNG.
 *
 * @throws DataError `pack.png-invalid` for anything else, or a damaged one.
 */
export function decodePng(bytes: Uint8Array): RgbImage {
  if (SIGNATURE.some((byte, i) => bytes[i] !== byte)) refuse('no signature');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const data: Uint8Array[] = [];
  let width = 0;
  let height = 0;
  let ended = false;
  for (let at = SIGNATURE.length; !ended;) {
    if (at + 12 > bytes.length) refuse('cut short');
    const length = view.getUint32(at);
    const end = at + 8 + length;
    if (end + 4 > bytes.length) refuse('a chunk leaves the file');
    if (view.getUint32(end) !== crc32(bytes.subarray(at + 4, end))) refuse('wrong CRC');
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    if (type === 'IHDR') {
      width = view.getUint32(at + 8);
      height = view.getUint32(at + 12);
      const kind = bytes.subarray(at + 16, at + 21).join();
      if (kind !== '8,2,0,0,0') refuse('not 8-bit RGB without interlacing');
      if (width < 1 || height < 1 || width > MAX_EDGE || height > MAX_EDGE) refuse('wrong size');
    } else if (type === 'IDAT') {
      data.push(bytes.subarray(at + 8, end));
    }
    ended = type === 'IEND';
    at = end + 4;
  }
  if (width === 0 || data.length === 0) refuse('no image');
  const row = width * PIXEL;
  let filtered: Uint8Array;
  try {
    filtered = inflateSync(Buffer.concat(data), { maxOutputLength: (row + 1) * height });
  } catch {
    refuse('the image data does not inflate to the size of the image');
  }
  if (filtered.length !== (row + 1) * height) refuse('the image data is short');
  const rgb = new Uint8Array(row * height);
  for (let y = 0; y < height; y += 1) {
    const at = y * (row + 1);
    const type = filtered[at] ?? 0;
    if (type > 4) refuse('unknown row filter');
    unfilter(type, filtered.subarray(at + 1, at + 1 + row), rgb, y * row, row);
  }
  return { width, height, rgb };
}
