/**
 * Grid files on the disk: writing one tile after the other, and reading tiles back.
 *
 * @remarks
 * Owns: `GridFileWriter` and `GridFile`; compressing the payloads.
 * Does not own: the format and its checks (`@miltiadis/terrain`) or what a tile holds (`../steps/grid.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * INVARIANT: the head is written last, so an unfinished file begins with zeros and nothing opens it.
 */
import { closeSync, fstatSync, openSync, readSync, writeSync } from 'node:fs';
import { promisify } from 'node:util';
import { deflateRaw } from 'node:zlib';
import { DataError, GRID_TILE_CELLS, InvariantError } from '@miltiadis/domain';
import {
  createGridWriter,
  GRID_ENTRY_BYTES,
  GRID_HEADER_BYTES,
  parseGridHeader,
  parseGridIndex,
  TILE_FLAG,
  type GridFileSpec,
  type GridHeader,
  type GridIndex,
  type GridTile,
  type GridWriter,
} from '@miltiadis/terrain';
import { COMPRESSOR, PREDICTOR, type ChildTile, type TileCells } from '@miltiadis/terrain/kernels';
import { sha256NodeFactory } from '../../hash/sha256-node.ts';
import type { GridKernels } from './kernels.ts';

const deflate = promisify(deflateRaw);

/** The balance of size and time: level 9 makes files 1 % smaller in three times the time. */
const DEFLATE = { level: 6, memLevel: 9 } as const;

/** New cells for one tile. */
export const tileCells = (cellBytes: number): TileCells =>
  cellBytes === 2
    ? new Uint16Array(GRID_TILE_CELLS * GRID_TILE_CELLS)
    : new Uint8Array(GRID_TILE_CELLS * GRID_TILE_CELLS);

function readAt(file: number, at: number, length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  for (let done = 0; done < length;) {
    const read = readSync(file, bytes, done, length - done, at + done);
    if (read === 0) throw new DataError('grid.invalid', { field: 'file' }, { data: { at } });
    done += read;
  }
  return bytes;
}

/** Where a written tile lies, enough to read it back before the file is whole. */
interface Written {
  readonly at: number;
  readonly bytes: number;
  readonly codec: number;
  readonly base: number;
  readonly shift: number;
  readonly constant: number | null;
}

/** Writes a grid file; its tiles can be read back at once. */
export class GridFileWriter {
  readonly #kernels: GridKernels;
  readonly #writer: GridWriter;
  readonly #cellBytes: 1 | 2;
  readonly #file: number;
  readonly #written = new Map<number, Written>();
  #end: number;

  constructor(path: string, spec: GridFileSpec, kernels: GridKernels) {
    this.#kernels = kernels;
    this.#writer = createGridWriter(spec, sha256NodeFactory.create());
    this.#cellBytes = spec.layer === 'elevation' ? 2 : 1;
    this.#end = this.#writer.headBytes;
    this.#file = openSync(path, 'w+');
  }

  /** Adds tiles whose keys ascend, compressing them side by side. */
  async add(tiles: readonly GridTile[]): Promise<void> {
    const predictor = this.#cellBytes === 2 ? PREDICTOR.gradientSplit : PREDICTOR.none;
    const packed = await Promise.all(
      tiles.map(async ({ cells }) => {
        // Neighbours of a class or a tree height are equal rather than close: no predictor helps them.
        const filtered = this.#kernels.filter(cells, predictor);
        return { predictor, deflated: new Uint8Array(await deflate(filtered, DEFLATE)) };
      }),
    );
    tiles.forEach((tile, i) => {
      const cells = packed[i] ?? null;
      const payload = this.#writer.add(tile, cells);
      if (payload.length > 0) writeSync(this.#file, payload, 0, payload.length, this.#end);
      this.#written.set(tile.key, {
        at: this.#end,
        bytes: payload.length,
        // The writer returns the compressed bytes themselves, or the plain tile when that is shorter.
        codec: payload === cells?.deflated ? predictor | (COMPRESSOR.deflate << 4) : 0,
        base: tile.base,
        shift: tile.shift,
        constant: payload.length === 0 ? (tile.cells[0] ?? 0) : null,
      });
      this.#end += payload.length;
    });
  }

  /** The tile with `key` as it was added, or null when it was not. */
  read(key: number): ChildTile | null {
    const entry = this.#written.get(key);
    if (entry === undefined) return null;
    const { base, shift, constant } = entry;
    const cells = tileCells(this.#cellBytes);
    if (constant !== null) return { cells: cells.fill(constant), base, shift };
    const payload = readAt(this.#file, entry.at, entry.bytes);
    if (!this.#kernels.decode(payload, entry.codec, null, cells)) {
      throw new InvariantError('grid.read-back', { data: { key } });
    }
    return { cells, base, shift };
  }

  /** Writes the head; returns the content hash and the size of the file. */
  finish(): { readonly contentHash: string; readonly bytes: number } {
    const { head, contentHash, fileBytes } = this.#writer.finish();
    writeSync(this.#file, head, 0, head.length, 0);
    return { contentHash, bytes: fileBytes };
  }

  /** Closes the file, finished or not. */
  close(): void {
    closeSync(this.#file);
  }
}

/** A grid file open for reading, its header and index checked. */
export class GridFile {
  readonly header: GridHeader;
  readonly index: GridIndex;
  readonly bytes: number;
  readonly #file: number;

  private constructor(file: number, header: GridHeader, index: GridIndex, bytes: number) {
    this.#file = file;
    this.header = header;
    this.index = index;
    this.bytes = bytes;
  }

  /**
   * Opens the file at `path`.
   *
   * @throws DataError as `parseGridHeader` and `parseGridIndex` give it.
   */
  static open(path: string): GridFile {
    const file = openSync(path, 'r');
    try {
      const { size } = fstatSync(file);
      const head = readAt(file, 0, Math.min(size, GRID_HEADER_BYTES));
      const header = parseGridHeader(head, size);
      if (!header.ok) throw header.error;
      const entries = readAt(file, GRID_HEADER_BYTES, header.value.tileCount * GRID_ENTRY_BYTES);
      const index = parseGridIndex(header.value, entries);
      if (!index.ok) throw index.error;
      return new GridFile(file, header.value, index.value, size);
    } catch (error) {
      closeSync(file);
      throw error;
    }
  }

  /** The bytes of the header. */
  head(): Uint8Array {
    return readAt(this.#file, 0, GRID_HEADER_BYTES);
  }

  /**
   * The cells of entry `i` of the index.
   *
   * @throws DataError `grid.invalid` for a damaged tile.
   */
  tile(i: number, kernels: GridKernels): TileCells {
    const { index, header } = this;
    const cells = tileCells(header.cellBytes);
    if (((index.flags[i] ?? 0) & TILE_FLAG.constant) !== 0) return cells.fill(index.minQs[i] ?? 0);
    const at = header.dataOffset + (index.payloadOffsets[i] ?? 0);
    const payload = readAt(this.#file, at, index.payloadBytes[i] ?? 0);
    if (!kernels.decode(payload, index.codecs[i] ?? 0, index.crcs[i] ?? 0, cells)) {
      throw new DataError('grid.invalid', { field: 'crc' }, { data: { entry: i } });
    }
    return cells;
  }

  /**
   * Reads the bytes at `offset` into `dst`, as a byte source of the tile cache does.
   *
   * @throws DataError `grid.invalid` when the file ends before.
   */
  read(offset: number, dst: Uint8Array): void {
    dst.set(readAt(this.#file, offset, dst.length));
  }

  close(): void {
    closeSync(this.#file);
  }
}
