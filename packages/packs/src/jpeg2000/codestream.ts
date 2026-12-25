/**
 * The tiles of a JPEG 2000 codestream, each cut out as a small codestream of its own (ISO/IEC 15444-1, annex A).
 *
 * @remarks
 * Owns: `openCodestream`: the size, the depth and the place of every tile in the file; `tileOf`.
 * Does not own: decoding (`../decoders.ts`) or the boxes around a codestream (`boxes.ts`).
 * Runs in: Node 24 and 26, and an Electron utility process.
 *
 * A picture of 100 km would take gigabytes when decoded whole. Its tiles are independent of each other, so one
 * after another needs the memory of one.
 */
import type { Bytes } from '../open-file.ts';

/** Markers of a codestream. */
const MARK = { soc: 0xff4f, siz: 0xff51, sot: 0xff90, eoc: 0xffd9 } as const;
/** Lists of the lengths of tiles and packets, which are not those of a cut-out tile, and not needed. */
const LENGTHS = [0xff55, 0xff57];
/** All packet headers of the picture in one place: they cannot be cut by tile. */
const PACKED_HEADERS = 0xff60;

/** A codestream starts with a few kilobytes of settings; far more is a damaged file. */
const MOST_HEADER_BYTES = 4 * 1024 * 1024;
/** `SOT` and what it says of a part of a tile. */
const PART_BYTES = 12;
const MOST_TILES = 65_535;

/** Where one part of a tile lies in the file. */
interface Part {
  readonly at: number;
  readonly length: number;
}

/** The codestream of a picture. */
export interface Codestream {
  /** Pixels across and down. */
  readonly size: readonly [number, number];
  readonly components: number;
  /** The bits of a sample, the same in every component. */
  readonly depth: number;
  /** The tiles by their number. A tile without parts is missing in the file. */
  readonly tiles: readonly Tile[];
  /** `SIZ`, and the other settings of the main header. */
  readonly header: readonly [siz: Buffer, others: Buffer];
}

/** A tile: its pixels from the corner of the picture, and its parts in the file. */
export interface Tile {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly parts: readonly Part[];
  /** The numbers that stand in `SIZ` for a picture of this tile alone, by their place in the segment. */
  readonly siz: readonly (readonly [at: number, value: number])[];
}

/** The places of numbers in `SIZ`, from its marker. */
const SIZ = {
  ...{ right: 6, bottom: 10, left: 14, top: 18 },
  ...{ tileWidth: 22, tileHeight: 26, tileLeft: 30, tileTop: 34 },
  ...{ components: 38, first: 40 },
} as const;

/** The tiles without their parts, or null for a size that makes no sense. */
function gridOf(siz: Buffer): Omit<Tile, 'parts'>[] | null {
  const at = (key: Exclude<keyof typeof SIZ, 'components' | 'first'>): number =>
    siz.readUInt32BE(SIZ[key]);
  const [right, bottom, left, top] = [at('right'), at('bottom'), at('left'), at('top')];
  const [tileWidth, tileHeight] = [at('tileWidth'), at('tileHeight')];
  const [tileLeft, tileTop] = [at('tileLeft'), at('tileTop')];
  const isSound =
    right > left &&
    bottom > top &&
    tileWidth > 0 &&
    tileHeight > 0 &&
    tileLeft <= left &&
    tileTop <= top &&
    tileLeft + tileWidth > left &&
    tileTop + tileHeight > top;
  if (!isSound) return null;
  const across = Math.ceil((right - tileLeft) / tileWidth);
  const down = Math.ceil((bottom - tileTop) / tileHeight);
  if (across * down > MOST_TILES) return null;
  return Array.from({ length: across * down }, (_, i) => {
    const x = tileLeft + (i % across) * tileWidth;
    const y = tileTop + Math.floor(i / across) * tileHeight;
    const [x0, y0] = [Math.max(x, left), Math.max(y, top)];
    const [x1, y1] = [Math.min(x + tileWidth, right), Math.min(y + tileHeight, bottom)];
    return {
      ...{ x: x0 - left, y: y0 - top, width: x1 - x0, height: y1 - y0 },
      siz: [
        ...([
          [SIZ.right, x1],
          [SIZ.bottom, y1],
          [SIZ.left, x0],
          [SIZ.top, y0],
        ] as const),
        ...([
          [SIZ.tileLeft, x],
          [SIZ.tileTop, y],
        ] as const),
      ],
    };
  });
}

/** The main header from `start`, and where the first tile begins; null when it is damaged. */
function mainHeader(
  file: Bytes,
  start: number,
): { header: Codestream['header']; end: number } | null {
  if (file.read(start, 2).readUInt16BE() !== MARK.soc) return null;
  const others: Buffer[] = [];
  let siz: Buffer | null = null;
  for (let at = start + 2; at < start + MOST_HEADER_BYTES;) {
    const head = file.read(at, 4);
    const marker = head.readUInt16BE();
    if (marker === MARK.sot) {
      return siz === null ? null : { header: [siz, Buffer.concat(others)], end: at };
    }
    const segment = file.read(at, 2 + head.readUInt16BE(2));
    if (segment.length < 4 || marker < 0xff00 || marker === PACKED_HEADERS) return null;
    if (marker === MARK.siz) siz = segment;
    else if (!LENGTHS.includes(marker)) others.push(segment);
    at += segment.length;
  }
  return null;
}

/** The depth that all components of `siz` have; null when they differ, have a sign or are not on every pixel. */
function depthOf(siz: Buffer, components: number): number | null {
  if (components === 0 || siz.length !== SIZ.first + 3 * components) return null;
  const [first = 255] = siz.subarray(SIZ.first);
  for (let i = 0; i < components; i += 1) {
    const [depth, across, down] = siz.subarray(SIZ.first + 3 * i);
    if (depth !== first || across !== 1 || down !== 1) return null;
  }
  // The highest bit is the sign, the others hold the depth less one.
  return first < 16 ? first + 1 : null;
}

/**
 * Reads the main header of the codestream from `start` to `end` of `file` and finds its tiles; null when it is
 * damaged or of a kind that is not read: a sign, more than 16 bits, or colours on fewer pixels than others.
 */
export function openCodestream(file: Bytes, start: number, end: number): Codestream | null {
  const main = mainHeader(file, start);
  const [siz] = main?.header ?? [];
  if (main === null || siz === undefined || siz.length < SIZ.first) return null;
  const components = siz.readUInt16BE(SIZ.components);
  const depth = depthOf(siz, components);
  const grid = gridOf(siz);
  if (depth === null || grid === null) return null;
  const parts: Part[][] = grid.map(() => []);
  for (let at = main.end; at + PART_BYTES <= end;) {
    const head = file.read(at, PART_BYTES);
    if (head.readUInt16BE() !== MARK.sot) break;
    const stated = head.readUInt32BE(6);
    // The last part may leave its length open: it goes to the end mark.
    const length = stated === 0 ? end - 2 - at : stated;
    const own = parts[head.readUInt16BE(4)];
    if (length < PART_BYTES || at + length > end || own === undefined) return null;
    own.push({ at, length });
    at += length;
  }
  return {
    size: [
      siz.readUInt32BE(SIZ.right) - siz.readUInt32BE(SIZ.left),
      siz.readUInt32BE(SIZ.bottom) - siz.readUInt32BE(SIZ.top),
    ],
    ...{ components, depth, header: main.header },
    tiles: grid.map((tile, i) => ({ ...tile, parts: parts[i] ?? [] })),
  };
}

/** The codestream of `tile` alone. */
export function tileOf(file: Bytes, { header: [siz, others] }: Codestream, tile: Tile): Buffer {
  const own = Buffer.from(siz);
  for (const [at, value] of tile.siz) own.writeUInt32BE(value, at);
  const mark = (marker: number): Buffer => Buffer.from([marker >> 8, marker & 0xff]);
  const parts = tile.parts.map(({ at, length }) => {
    const part = file.read(at, length);
    // The number of the tile: it is the only one now.
    part.writeUInt16BE(0, 4);
    return part;
  });
  return Buffer.concat([mark(MARK.soc), own, others, ...parts, mark(MARK.eoc)]);
}
