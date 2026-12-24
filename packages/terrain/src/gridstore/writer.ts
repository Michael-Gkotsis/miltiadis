/**
 * Writing a grid file tile by tile (M2 plan 3.2).
 *
 * @remarks
 * Owns: `createGridWriter`: the index, the choice between the compressed and the plain tile, the hashes
 * and the CRCs.
 * Does not own: making the tiles (the pack builder; the patch import), compressing them (each host's
 * zlib, on the bytes of `filterTileTs` or `tk_tile_filter`), or the file: the caller appends the payloads
 * and writes the head last.
 * Runs in: Node, terrain workers. No DOM, no Node imports.
 *
 * INVARIANT: what this writes, `reader.ts` accepts. A file whose head is not written yet begins with
 * zeros, so nobody can take it for a whole one.
 *
 * DETERMINISM: tiles come in ascending order of their key, so the content hash needs no second pass.
 */
import {
  frameHashOf,
  fromHex,
  GRID_TILE_CELLS,
  InvariantError,
  zoneWord,
  type GridFrame,
  type GridLayer,
  type Hasher,
} from '@miltiadis/domain';
import { crc32Ts } from '../kernels/ts/crc32.ts';
import type { TileCells } from '../kernels/ts/predictor.ts';
import { COMPRESSOR } from '../kernels/ts/tile-codec.ts';
import { GridContentHash } from './content-hash.ts';
import {
  ENTRY_AT,
  GRID_ENTRY_BYTES,
  GRID_HEADER_BYTES,
  GRID_MAGIC,
  GRID_VERSION,
  HEADER_AT,
  LAYER_KINDS,
  PLANE,
  TILE_FLAG,
  tileBytesOf,
} from './format.ts';

/** What a file holds, known before its first tile. */
export interface GridFileSpec {
  readonly layer: GridLayer['key'];
  readonly frame: GridFrame;
  readonly planes: readonly (keyof typeof PLANE)[];
  /** Tiles that will be added, constant ones too. */
  readonly tileCount: number;
}

/** A tile to write. */
export interface GridTile {
  /** From `tileKey`. */
  readonly key: number;
  /** `TILE_FLAG` bits; the writer sets `constant` and `hasNoData` itself. */
  readonly flags: number;
  readonly shift: number;
  readonly sourceIx: number;
  readonly base: number;
  readonly cells: TileCells;
}

/** The tile's cells compressed by the host: raw DEFLATE of the bytes after `predictor`. */
export interface PackedCells {
  readonly predictor: number;
  readonly deflated: Uint8Array;
}

/** Writes one grid file. */
export interface GridWriter {
  /** Bytes at the start of the file that `finish` returns; the first payload follows them. */
  readonly headBytes: number;
  /**
   * Adds the next tile. Returns the bytes to append to the file: the shorter of the packed and the plain
   * tile, or none for a constant one.
   *
   * @throws InvariantError when the keys do not ascend or a tile has the wrong size.
   */
  add(tile: GridTile, packed: PackedCells | null): Uint8Array;
  /** The header and the index, to write at the start of the file, and the content hash. */
  finish(): { readonly head: Uint8Array; readonly contentHash: string; readonly fileBytes: number };
}

/** What the cells of a tile are together. */
export interface CellFacts {
  /** Smallest and largest value; the no-data code in both when no cell has a value. */
  readonly minQ: number;
  readonly maxQ: number;
  readonly hasNoData: boolean;
}

/** The smallest and largest of `cells` that are not `noData`. */
export function cellFacts(cells: TileCells, noData: number): CellFacts {
  let minQ = noData;
  let maxQ = 0;
  let hasNoData = false;
  for (const q of cells) {
    if (q === noData) {
      hasNoData = true;
      continue;
    }
    if (q < minQ) minQ = q;
    if (q > maxQ) maxQ = q;
  }
  return minQ === noData ? { minQ, maxQ: noData, hasNoData } : { minQ, maxQ, hasNoData };
}

/**
 * Starts a grid file. `hasher` is a fresh SHA-256.
 *
 * @throws InvariantError `grid.layer` for a layer that has no kind number.
 */
export function createGridWriter(spec: GridFileSpec, hasher: Hasher): GridWriter {
  const { frame, tileCount } = spec;
  const kindNumber = LAYER_KINDS.findIndex(({ key }) => key === spec.layer);
  const kind = LAYER_KINDS[kindNumber];
  if (kind === undefined) throw new InvariantError('grid.layer');
  const headBytes = GRID_HEADER_BYTES + tileCount * GRID_ENTRY_BYTES;
  const head = new Uint8Array(headBytes);
  const view = new DataView(head.buffer);
  head.set(GRID_MAGIC, HEADER_AT.magic);
  view.setUint16(HEADER_AT.formatVersion, GRID_VERSION, true);
  view.setUint16(HEADER_AT.headerBytes, GRID_HEADER_BYTES, true);
  view.setUint8(HEADER_AT.layerKind, kindNumber);
  view.setUint8(HEADER_AT.cellBytes, kind.cellBytes);
  const mask = spec.planes.reduce((bits, plane) => bits | (1 << PLANE[plane]), 0);
  view.setUint8(HEADER_AT.planeMask, mask);
  view.setUint8(HEADER_AT.levelCount, frame.levelCount);
  view.setUint16(HEADER_AT.tileSize, GRID_TILE_CELLS, true);
  view.setUint16(HEADER_AT.zone, zoneWord(frame), true);
  view.setUint32(HEADER_AT.cellMm, frame.cellMm, true);
  view.setUint32(HEADER_AT.cols, frame.cols, true);
  view.setUint32(HEADER_AT.rows, frame.rows, true);
  view.setUint32(HEADER_AT.valueUnitUm, kind.valueUnitUm, true);
  view.setBigInt64(HEADER_AT.originEastingMm, BigInt(frame.originEastingMm), true);
  view.setBigInt64(HEADER_AT.originNorthingMm, BigInt(frame.originNorthingMm), true);
  view.setUint32(HEADER_AT.noData, kind.noData, true);
  view.setUint32(HEADER_AT.tileCount, tileCount, true);
  view.setBigUint64(HEADER_AT.indexOffset, BigInt(GRID_HEADER_BYTES), true);
  view.setBigUint64(HEADER_AT.dataOffset, BigInt(headBytes), true);
  const frameHash = fromHex(frameHashOf(frame));
  if (!frameHash.ok) throw new InvariantError('grid.frame-hash');
  head.set(frameHash.value, HEADER_AT.frameHash);

  const hash = new GridContentHash(hasher, head);
  let count = 0;
  let dataBytes = 0;
  return {
    headBytes,
    add(tile, packed) {
      const { cells, key, shift, sourceIx, base } = tile;
      const bytes = new Uint8Array(cells.buffer, cells.byteOffset, cells.byteLength);
      if (count >= tileCount || bytes.length !== tileBytesOf(kind.cellBytes)) {
        throw new InvariantError('grid.tile-size');
      }
      const { minQ, maxQ, hasNoData } = cellFacts(cells, kind.noData);
      const isConstant = minQ === maxQ && (!hasNoData || minQ === kind.noData);
      const flags =
        (tile.flags & ~(TILE_FLAG.constant | TILE_FLAG.hasNoData)) |
        (isConstant ? TILE_FLAG.constant : 0) |
        (hasNoData ? TILE_FLAG.hasNoData : 0);
      hash.add({ key, flags, shift, sourceIx, base }, isConstant ? minQ : bytes);

      const isSmaller = packed !== null && packed.deflated.length < bytes.length;
      const payload = isConstant ? new Uint8Array(0) : isSmaller ? packed.deflated : bytes;
      const at = GRID_HEADER_BYTES + count * GRID_ENTRY_BYTES;
      view.setUint32(at + ENTRY_AT.key, key, true);
      view.setUint8(at + ENTRY_AT.flags, flags);
      const codec = isSmaller && !isConstant ? packed.predictor | (COMPRESSOR.deflate << 4) : 0;
      view.setUint8(at + ENTRY_AT.codec, codec);
      view.setUint8(at + ENTRY_AT.shift, shift);
      view.setUint8(at + ENTRY_AT.sourceIx, sourceIx);
      view.setBigUint64(at + ENTRY_AT.payloadOffset, BigInt(dataBytes), true);
      view.setUint32(at + ENTRY_AT.payloadBytes, payload.length, true);
      view.setInt32(at + ENTRY_AT.base, base, true);
      view.setUint16(at + ENTRY_AT.minQ, minQ, true);
      view.setUint16(at + ENTRY_AT.maxQ, maxQ, true);
      view.setUint32(at + ENTRY_AT.crc, crc32Ts(bytes), true);
      count += 1;
      dataBytes += payload.length;
      return payload;
    },
    finish() {
      if (count !== tileCount) throw new InvariantError('grid.tile-count');
      const contentHash = hash.digest();
      const digest = fromHex(contentHash);
      if (!digest.ok) throw new InvariantError('grid.content-hash');
      head.set(digest.value, HEADER_AT.contentHash);
      view.setBigUint64(HEADER_AT.dataBytes, BigInt(dataBytes), true);
      view.setUint32(HEADER_AT.crc, crc32Ts(head.subarray(0, HEADER_AT.crc)), true);
      return { head, contentHash, fileBytes: headBytes + dataBytes };
    },
  };
}
