/**
 * The page table and the columns of the tiles: which page a tile has, and what its word says (M2 plan
 * 3.5).
 *
 * @remarks
 * Owns: the states of a page, `SharedTables` (the views on the tables that all workers share), and
 * `PageMap`, the numbering of the tiles of one frame.
 * Does not own: changing a word (`tile-cache.ts`, `tile-pool.ts`), the offsets (`@miltiadis/domain/layout`).
 * Runs in: terrain workers, the simulation worker, Node. No DOM, no Node imports.
 *
 * THREAD: `pageWords`, `blocks` and the pool lock are shared by all workers. A word changes only by
 * `Atomics`. The columns of a page are written by the worker that has claimed it, before it publishes the
 * word, and read only after a reader has seen that word.
 */
import { InvariantError, tileCountOf, tilesAtLevel, type GridFrame } from '@miltiadis/domain';
import { HEADER, PARTS, SIZES } from '@miltiadis/domain/layout';
import { LAYER_KINDS, PLANE } from '../gridstore/format.ts';
import type { WasmMemory } from '../kernels/wasm-types.ts';
import { headerWord, i32At, u16At, u32At, u8At } from '../memory/views.ts';

/** The words without a payload, and the bits that name the state of the others. */
export const PAGE = {
  absent: 0,
  /** One worker loads the tile; the others wait on the word. */
  loading: 1,
  /** Reading or decoding failed; cleared when the pack is opened again. */
  failed: 2,
  /** All cells have the value in the low bits. */
  constant: 0x4000_0000,
  /** A worker is about to free the slot; the word is this for a few instructions only. */
  evicting: 0x6000_0000,
  /** The tile is in the half block in the low bits: the highest bit alone, as a signed word. */
  resident: -0x8000_0000,
} as const;

const STATE_MASK = -0x2000_0000;

/** The state of a word: one of `PAGE.constant`, `evicting` and `resident`, or 0 for the first three. */
export const stateOf = (word: number): number => word & STATE_MASK;

/** The half block of a resident word, or the value of a constant one. */
export const payloadOf = (word: number): number => word & ~STATE_MASK;

/** The tables, as every worker sees them. */
export interface SharedTables {
  readonly memory: WasmMemory;
  readonly pageWords: Int32Array;
  readonly base: Int32Array;
  readonly minQ: Uint16Array;
  readonly maxQ: Uint16Array;
  readonly crc: Uint32Array;
  readonly shift: Uint8Array;
  readonly flags: Uint8Array;
  readonly sourceRank: Uint8Array;
  readonly codec: Uint8Array;
  /** By `derivedIndex`: hash of what a derived tile was made from. */
  readonly derivedStamp: Uint32Array;
  /** Rows of `BLOCK_ENTRY`. */
  readonly blocks: Int32Array;
  /** One for each block: used since the eviction clock last passed. A hint, so plain writes do. */
  readonly referenced: Uint8Array;
  /** One word, 0 free and 1 held. */
  readonly lock: Int32Array;
  readonly poolOffset: number;
  readonly poolBlocks: number;
}

/** The tables of `memory`. */
export function sharedTables(memory: WasmMemory): SharedTables {
  const poolBlocks = headerWord(memory, HEADER.tilePoolBlocks);
  return {
    memory,
    pageWords: i32At(memory, PARTS.pageTable.offset, PARTS.pageTable.count),
    base: i32At(memory, PARTS.pageBase.offset, PARTS.pageBase.count),
    minQ: u16At(memory, PARTS.pageMinQ.offset, PARTS.pageMinQ.count),
    maxQ: u16At(memory, PARTS.pageMaxQ.offset, PARTS.pageMaxQ.count),
    crc: u32At(memory, PARTS.pageCrc.offset, PARTS.pageCrc.count),
    shift: u8At(memory, PARTS.pageShift.offset, PARTS.pageShift.count),
    flags: u8At(memory, PARTS.pageFlags.offset, PARTS.pageFlags.count),
    sourceRank: u8At(memory, PARTS.pageSourceRank.offset, PARTS.pageSourceRank.count),
    codec: u8At(memory, PARTS.pageCodec.offset, PARTS.pageCodec.count),
    derivedStamp: u32At(memory, PARTS.derivedStamp.offset, PARTS.derivedStamp.count),
    blocks: i32At(memory, PARTS.blockTable.offset, poolBlocks * 4),
    referenced: u8At(memory, PARTS.blockReferenced.offset, poolBlocks),
    lock: i32At(memory, PARTS.header.offset + HEADER.poolLock, 1),
    poolOffset: headerWord(memory, HEADER.tilePoolOffset),
    poolBlocks,
  };
}

/** Byte offset in the memory of half block `half`. */
export const halfOffset = (tables: SharedTables, half: number): number =>
  tables.poolOffset + (half * SIZES.poolBlockBytes) / 2;

/** What the index of a file, or the making of a tile, says of it. */
export interface TileColumns {
  readonly base: number;
  readonly minQ: number;
  readonly maxQ: number;
  readonly crc: number;
  readonly shift: number;
  readonly flags: number;
  readonly sourceRank: number;
  readonly codec: number;
}

/** Writes the columns of `page`. THREAD: only the worker that has claimed the page, or that opens. */
export function setColumns(tables: SharedTables, page: number, columns: TileColumns): void {
  tables.base[page] = columns.base;
  tables.minQ[page] = columns.minQ;
  tables.maxQ[page] = columns.maxQ;
  tables.crc[page] = columns.crc;
  tables.shift[page] = columns.shift;
  tables.flags[page] = columns.flags;
  tables.sourceRank[page] = columns.sourceRank;
  tables.codec[page] = columns.codec;
}

/** A tile of a layer, by its place. */
export interface TileAddress {
  /** Number of the layer kind, 0 to 3, or of a kind of `DERIVED_KIND`. */
  readonly kind: number;
  readonly plane: number;
  readonly level: number;
  readonly col: number;
  readonly row: number;
  /** Its number in the page table. */
  readonly page: number;
}

/** Kinds of tiles that are made from others and kept beside the stored ones; each has one plane. */
export const DERIVED_KIND: { readonly slope: number } = { slope: SIZES.storedPlanes / 2 };

/** The place of a derived page in the columns that only such pages have. */
export const derivedIndex = (page: number): number =>
  page - SIZES.storedPlanes * SIZES.tilesPerPlane;

/** Numbers the tiles of one frame. */
export class PageMap {
  readonly frame: GridFrame;
  /** For each level, the pages before it in a plane. */
  readonly #levelStart: readonly number[];
  readonly #nativeLevels: readonly number[];

  /**
   * The numbering for `frame`; `nativeLevels` holds, by layer kind, the finest level that the pack has
   * everywhere.
   *
   * @throws InvariantError `terrain.frame-too-large` for a frame with more tiles than a plane of the
   * table; the pack builder makes none.
   */
  constructor(frame: GridFrame, nativeLevels: readonly number[]) {
    if (tileCountOf(frame) > SIZES.tilesPerPlane) {
      throw new InvariantError('terrain.frame-too-large');
    }
    this.frame = frame;
    this.#nativeLevels = nativeLevels;
    const starts: number[] = [];
    let next = 0;
    for (let level = 0; level < frame.levelCount; level += 1) {
      starts.push(next);
      next += tilesAtLevel(frame.cols, level) * tilesAtLevel(frame.rows, level);
    }
    this.#levelStart = starts;
  }

  /** The finest level that the pack has everywhere for a layer kind. */
  nativeLevel(kind: number): number {
    return this.#nativeLevels[kind] ?? 0;
  }

  /** A tile of the frame of a kind of `DERIVED_KIND`. */
  derivedTile(kind: number, level: number, col: number, row: number): TileAddress {
    const plane = SIZES.storedPlanes + kind - DERIVED_KIND.slope;
    const page = plane * SIZES.tilesPerPlane + this.#indexOf(level, col, row);
    return { kind, plane: PLANE.value, level, col, row, page };
  }

  #indexOf(level: number, col: number, row: number): number {
    return (this.#levelStart[level] ?? 0) + row * tilesAtLevel(this.frame.cols, level) + col;
  }

  /**
   * A tile of the frame. Up to the native level the highest cell and the only cell are the same, so the
   * plane `max` is the plane `value` there.
   */
  tile(kind: number, plane: number, level: number, col: number, row: number): TileAddress {
    const stored = level <= this.nativeLevel(kind) ? PLANE.value : plane;
    const page = (kind * 2 + stored) * SIZES.tilesPerPlane + this.#indexOf(level, col, row);
    return { kind, plane: stored, level, col, row, page };
  }
}

/** Bytes of a cell of a layer kind. */
export const cellBytesOf = (kind: number): 1 | 2 => LAYER_KINDS[kind]?.cellBytes ?? 1;
