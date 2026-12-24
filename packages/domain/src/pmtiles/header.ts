/**
 * The 127-byte header of a PMTiles v3 archive (specification section 3).
 *
 * @remarks
 * Owns: `PmHeader`, the codes of tile types and compressions that the project writes, and
 * `encodeHeader`.
 * Does not own: reading a header (the `pmtiles` reader); where the sections lie (the writer).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * UNITS: all numbers are little-endian. Bytes 0 to 6 `PMTiles`, byte 7 the version 3; from byte 8
 * eleven `u64` (offset and length of the root directory, the metadata, the leaf directories and the
 * tile data, then the counts of addressed tiles, entries and stored contents); bytes 96 to 101
 * clustered, internal compression, tile compression, tile type, minimum and maximum zoom; bytes 102
 * to 117 the south-west and north-east corners and bytes 119 to 126 the centre, each as longitude
 * then latitude in `i32` degrees x 10^7, with the centre zoom in byte 118.
 *
 * DETERMINISM: offsets and lengths may pass 2^32 and are written through `BigInt`, so no 32-bit
 * operation cuts them. Test: `encoding.test.ts`.
 */
import { InvariantError } from '../core/errors.ts';

/** The length of the header in bytes. */
export const PM_HEADER_BYTES = 127;

const COMPRESSION_CODES = { none: 1, gzip: 2 } as const;
const TILE_TYPE_CODES = { mvt: 1, png: 2, jpeg: 3, webp: 4 } as const;

/** How a section or the tiles of an archive are compressed. */
export type PmCompression = keyof typeof COMPRESSION_CODES;

/** What the tiles of an archive are. */
export type PmTileType = keyof typeof TILE_TYPE_CODES;

/** Every field of the header. Offsets count from the first byte of the archive, lengths in bytes. */
export interface PmHeader {
  readonly rootOffset: number;
  readonly rootLength: number;
  readonly metadataOffset: number;
  readonly metadataLength: number;
  readonly leavesOffset: number;
  /** 0 when there are no leaf directories. */
  readonly leavesLength: number;
  readonly dataOffset: number;
  readonly dataLength: number;
  /** Tiles that have an id, every tile of a run counted. */
  readonly addressedTiles: number;
  /** Directory entries that point at tiles; a run is one. */
  readonly tileEntries: number;
  /** Payloads stored in the tile data; equal ones are stored once. */
  readonly tileContents: number;
  /** True when the tile data is laid out in tile-id order. */
  readonly clustered: boolean;
  /** The compression of the directories and the metadata. */
  readonly internalCompression: PmCompression;
  readonly tileCompression: PmCompression;
  readonly tileType: PmTileType;
  readonly minZoom: number;
  readonly maxZoom: number;
  /** WGS 84 bounds, degrees x 10^7. */
  readonly minLonE7: number;
  readonly minLatE7: number;
  readonly maxLonE7: number;
  readonly maxLatE7: number;
  /** The zoom and place a viewer may start at. */
  readonly centerZoom: number;
  readonly centerLonE7: number;
  readonly centerLatE7: number;
}

/**
 * Checks that `value` is an integer the field can hold.
 *
 * @throws InvariantError `pmtiles.header-field` when it is not.
 */
function field(name: keyof PmHeader, value: number, lowest: number, highest: number): number {
  if (!Number.isInteger(value) || value < lowest || value > highest) {
    throw new InvariantError('pmtiles.header-field', { data: { field: name, value } });
  }
  return value;
}

/**
 * The header as its 127 bytes.
 *
 * @throws InvariantError `pmtiles.header-field` when a number does not fit its field.
 */
export function encodeHeader(header: PmHeader): Uint8Array {
  const out = new Uint8Array(PM_HEADER_BYTES);
  const view = new DataView(out.buffer);
  out.set([0x50, 0x4d, 0x54, 0x69, 0x6c, 0x65, 0x73, 3]); // "PMTiles", version 3
  const sections = [
    'rootOffset',
    'rootLength',
    'metadataOffset',
    'metadataLength',
    'leavesOffset',
    'leavesLength',
    'dataOffset',
    'dataLength',
    'addressedTiles',
    'tileEntries',
    'tileContents',
  ] as const;
  sections.forEach((name, i) => {
    const value = field(name, header[name], 0, Number.MAX_SAFE_INTEGER);
    view.setBigUint64(8 + 8 * i, BigInt(value), true);
  });
  view.setUint8(96, header.clustered ? 1 : 0);
  view.setUint8(97, COMPRESSION_CODES[header.internalCompression]);
  view.setUint8(98, COMPRESSION_CODES[header.tileCompression]);
  view.setUint8(99, TILE_TYPE_CODES[header.tileType]);
  view.setUint8(100, field('minZoom', header.minZoom, 0, 255));
  view.setUint8(101, field('maxZoom', header.maxZoom, 0, 255));
  view.setUint8(118, field('centerZoom', header.centerZoom, 0, 255));
  const degrees = [
    [102, 'minLonE7'],
    [106, 'minLatE7'],
    [110, 'maxLonE7'],
    [114, 'maxLatE7'],
    [119, 'centerLonE7'],
    [123, 'centerLatE7'],
  ] as const;
  for (const [at, name] of degrees) {
    view.setInt32(at, field(name, header[name], -0x8000_0000, 0x7fff_ffff), true);
  }
  return out;
}
