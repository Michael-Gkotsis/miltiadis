/**
 * The bytes of a grid file, version 1: its header and its tile index (M2 plan 3.2;
 * `docs/formats/grid-store-v1.md`).
 *
 * @remarks
 * Owns: `GridHeader` and `GridIndex`, the offsets of their fields, and what each layer kind holds.
 * Does not own: checking what a file says (`reader.ts`), making a file (`writer.ts`), the levels and
 * tiles of a frame (`grid-frame.ts` in `domain`) or a tile's payload (`../kernels/ts/tile-codec.ts`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * UNITS: little-endian. Offsets are bytes from the start of the record.
 */
import { GRID_TILE_CELLS, type GridFrame, type GridLayer } from '@miltiadis/domain';

/** The first four bytes of a grid file. */
export const GRID_MAGIC: Uint8Array = Uint8Array.of(0x54, 0x47, 0x53, 0x31); // TGS1

/** The version of the format that this code reads and writes. */
export const GRID_VERSION = 1;

/** Bytes of the header, and of one entry of the index that follows it. */
export const GRID_HEADER_BYTES = 160;
/** Bytes of one index entry. */
export const GRID_ENTRY_BYTES = 32;

/** Bytes that a payload may be longer than its decoded tile. */
export const PAYLOAD_EXCESS_BYTES = 1024;

/** Byte offsets of the header fields. */
export const HEADER_AT = {
  magic: 0,
  formatVersion: 4,
  headerBytes: 6,
  layerKind: 8,
  cellBytes: 9,
  planeMask: 10,
  levelCount: 11,
  tileSize: 12,
  zone: 14,
  cellMm: 16,
  cols: 20,
  rows: 24,
  valueUnitUm: 28,
  originEastingMm: 32,
  originNorthingMm: 40,
  noData: 48,
  tileCount: 52,
  indexOffset: 56,
  dataOffset: 64,
  dataBytes: 72,
  contentHash: 80,
  frameHash: 112,
  crc: 144,
  reserved: 148,
} as const;

/** Byte offsets of the fields of an index entry. */
export const ENTRY_AT = {
  key: 0,
  flags: 4,
  codec: 5,
  shift: 6,
  sourceIx: 7,
  payloadOffset: 8,
  payloadBytes: 16,
  base: 20,
  minQ: 24,
  maxQ: 26,
  crc: 28,
} as const;

/** Bits of the flags of a tile. */
export const TILE_FLAG = {
  /** Every cell has the value `minQ`; there is no payload. */
  constant: 1,
  /** Some cell has no data. */
  hasNoData: 2,
  /** The cells come from more than one source. */
  mixedSources: 4,
  /** A tile of a patch whose rest was filled from the pack. */
  filledFromBase: 8,
} as const;

/** The planes of a layer, by their number in a tile key; a header's mask has bit `1 << plane`. */
export const PLANE = { value: 0, max: 1 } as const;

/** What the cells of each layer kind are, by the kind's number. */
export const LAYER_KINDS: readonly {
  readonly key: GridLayer['key'];
  readonly cellBytes: 1 | 2;
  /** Micrometres of one step of a cell; 0 for codes. */
  readonly valueUnitUm: number;
  readonly noData: number;
}[] = [
  { key: 'elevation', cellBytes: 2, valueUnitUm: 10_000, noData: 0xffff },
  { key: 'surface', cellBytes: 1, valueUnitUm: 250_000, noData: 0xff },
  { key: 'canopy', cellBytes: 1, valueUnitUm: 250_000, noData: 0xff },
  { key: 'landcover', cellBytes: 1, valueUnitUm: 0, noData: 0xff },
];

/** What the header of a grid file says. */
export interface GridHeader {
  readonly layer: GridLayer['key'];
  readonly cellBytes: 1 | 2;
  readonly noData: number;
  /** Bit `1 << plane` for each plane that the file holds. */
  readonly planeMask: number;
  readonly frame: GridFrame;
  readonly frameHash: string;
  readonly tileCount: number;
  /** Byte offset of the payloads in the file. */
  readonly dataOffset: number;
  readonly dataBytes: number;
  readonly contentHash: string;
}

/** The index of a grid file, one element of each column for a tile, in ascending order of the key. */
export interface GridIndex {
  readonly keys: Uint32Array;
  readonly flags: Uint8Array;
  readonly codecs: Uint8Array;
  readonly shifts: Uint8Array;
  readonly sourceIxs: Uint8Array;
  /** Relative to `dataOffset`; a file may be larger than 4 GiB. */
  readonly payloadOffsets: Float64Array;
  readonly payloadBytes: Uint32Array;
  readonly bases: Int32Array;
  readonly minQs: Uint16Array;
  readonly maxQs: Uint16Array;
  readonly crcs: Uint32Array;
}

/** Bytes of a decoded tile with cells of `cellBytes`. */
export const tileBytesOf = (cellBytes: number): number =>
  GRID_TILE_CELLS * GRID_TILE_CELLS * cellBytes;

/** The key of tile `index` of `plane` and `level`; tiles count from the south-west, row by row. */
export const tileKey = (plane: number, level: number, index: number): number =>
  ((plane << 28) | (level << 24) | index) >>> 0;

/** The plane, the level and the number of the tile with `key`. */
export const tileOfKey = (key: number): { plane: number; level: number; index: number } => ({
  plane: key >>> 28,
  level: (key >>> 24) & 15,
  index: key & 0xff_ffff,
});

/** An empty index for `count` tiles. */
export const newGridIndex = (count: number): GridIndex => ({
  keys: new Uint32Array(count),
  flags: new Uint8Array(count),
  codecs: new Uint8Array(count),
  shifts: new Uint8Array(count),
  sourceIxs: new Uint8Array(count),
  payloadOffsets: new Float64Array(count),
  payloadBytes: new Uint32Array(count),
  bases: new Int32Array(count),
  minQs: new Uint16Array(count),
  maxQs: new Uint16Array(count),
  crcs: new Uint32Array(count),
});
