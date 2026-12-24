/**
 * Tiles from a grid file: the first links of the chain, for a patch and for the pack (M2 plan 2.4).
 *
 * @remarks
 * Owns: `GridFileSource`, finding a tile in the index of one file and decoding it into its slot.
 * Does not own: checking the file (`../gridstore/reader.ts`), reading it (`ByteSource`), the slot.
 * Runs in: terrain workers, Node. No DOM, no Node imports.
 */
import { err, ok, tilesAtLevel, type Result } from '@miltiadis/domain';
import {
  LAYER_KINDS,
  TILE_FLAG,
  tileKey,
  type GridHeader,
  type GridIndex,
} from '../gridstore/format.ts';
import type { ByteSource, TerrainError } from '../ports/byte-source.ts';
import type { TileSource } from '../ports/tile-source.ts';
import { setColumns, type SharedTables, type TileAddress } from './page-table.ts';
import type { TileKernels } from './tile-kernels.ts';

/** A grid file whose header and index were checked. */
export interface OpenGridFile {
  /** Its name, as the byte source knows it. */
  readonly file: string;
  readonly header: GridHeader;
  readonly index: GridIndex;
  /** By number of the source: its place by vertical error, 0 the smallest; 15 when it is not stated. */
  readonly sourceRanks: readonly number[];
}

/** The place of `key` in the ascending `keys`, or -1. */
function find(keys: Uint32Array, key: number): number {
  let low = 0;
  let high = keys.length - 1;
  while (low <= high) {
    const middle = (low + high) >>> 1;
    const found = keys[middle] ?? 0;
    if (found === key) return middle;
    if (found < key) low = middle + 1;
    else high = middle - 1;
  }
  return -1;
}

/** The tiles of one grid file. */
export class GridFileSource implements TileSource {
  readonly #grid: OpenGridFile;
  readonly #tables: SharedTables;
  readonly #bytes: ByteSource;
  readonly #kernels: TileKernels;

  /** The tiles of `grid`, read through `bytes`. */
  constructor(grid: OpenGridFile, tables: SharedTables, bytes: ByteSource, kernels: TileKernels) {
    this.#grid = grid;
    this.#tables = tables;
    this.#bytes = bytes;
    this.#kernels = kernels;
  }

  /** Reads and decodes the tile, or takes its one value from the index. */
  async load(
    tile: TileAddress,
    slot: number,
  ): Promise<Result<'loaded' | 'constant' | 'absent', TerrainError>> {
    const { file, header, index, sourceRanks } = this.#grid;
    if (LAYER_KINDS[tile.kind]?.key !== header.layer) return ok('absent');
    const number = tile.row * tilesAtLevel(header.frame.cols, tile.level) + tile.col;
    const at = find(index.keys, tileKey(tile.plane, tile.level, number));
    if (at < 0) return ok('absent');
    const codec = index.codecs[at] ?? 0;
    const crc = index.crcs[at] ?? 0;
    const flags = index.flags[at] ?? 0;
    setColumns(this.#tables, tile.page, {
      base: index.bases[at] ?? 0,
      minQ: index.minQs[at] ?? 0,
      maxQ: index.maxQs[at] ?? 0,
      shift: index.shifts[at] ?? 0,
      sourceRank: sourceRanks[index.sourceIxs[at] ?? 0] ?? 15,
      codec,
      crc,
      flags,
    });
    if ((flags & TILE_FLAG.constant) !== 0) return ok('constant');
    const offset = header.dataOffset + (index.payloadOffsets[at] ?? 0);
    return this.#kernels.withPayload(index.payloadBytes[at] ?? 0, async (payload) => {
      const read = await this.#bytes.read(file, offset, payload);
      if (!read.ok) return read;
      return this.#kernels.decode(payload, { codec, crc }, header.cellBytes, slot)
        ? ok('loaded')
        : err({ code: 'terrain.corrupt' });
    });
  }
}
