/**
 * The tile cache: a tile is loaded once, whoever asks for it, and stays while someone reads it (M2 plan
 * 2.4, 3.5; PERF-TER-01).
 *
 * @remarks
 * Owns: `TileCache`: claiming a page, waiting for another worker's load, asking the chain of sources,
 * and publishing the word.
 * Does not own: the slots (`tile-pool.ts`), the protocol of pins (`pins.ts`), the sources themselves.
 * Runs in: terrain workers, Node. No DOM, no Node imports.
 *
 * THREAD: each worker has its own `TileCache` on the shared tables. A page is loaded by the worker whose
 * exchange of `absent` for `loading` succeeds. The others wait on the word without blocking their
 * thread, so workers that load for each other never stop each other. Such a wait does not keep a Node
 * thread alive by itself: a worker listens for messages, as every worker of the application does.
 */
import { err, InvariantError, ok, type Result } from '@miltiadis/domain';
import type { WorkerKernels } from '../kernels/fallback.ts';
import type { ByteSource, TerrainError } from '../ports/byte-source.ts';
import type { TileLoad, TileSource } from '../ports/tile-source.ts';
import { GridFileSource, type OpenGridFile } from './grid-file-source.ts';
import { LayeredHeights } from './layered-heights.ts';
import {
  cellBytesOf,
  halfOffset,
  PAGE,
  PageMap,
  sharedTables,
  stateOf,
  type SharedTables,
  type TileAddress,
} from './page-table.ts';
import { untilChanged } from '../memory/until-changed.ts';
import { pinResident, unpin } from './pins.ts';
import { halfOf, TilePool } from './tile-pool.ts';
import { SlopeTileSource } from './slope-tile.ts';
import { TileKernels } from './tile-kernels.ts';
import { VirtualTileSource, type TilePins } from './virtual-tile.ts';

/** Milliseconds that a worker sleeps while another is in the few instructions of an eviction. */
const EVICTION_WAIT_MS = 1;

/** The tiles of one open pack, as one worker uses them. */
export class TileCache implements TilePins {
  /** The numbering of its tiles. */
  readonly map: PageMap;
  readonly tables: SharedTables;
  readonly #pool: TilePool;
  readonly #sources: readonly TileSource[];

  /** The tiles of `map` in `pool`; `sources` makes the chain, whose last link pins other tiles. */
  constructor(
    tables: SharedTables,
    map: PageMap,
    pool: TilePool,
    sources: (pins: TilePins) => readonly TileSource[],
  ) {
    this.map = map;
    this.tables = tables;
    this.#pool = pool;
    this.#sources = sources(this);
  }

  /**
   * Loads the tile if need be and pins it, so that it stays until `unpin`.
   *
   * @returns The word of its page: `slotOf` gives the slot of a resident tile; a constant one has its
   * value in the low bits (`payloadOf`).
   */
  async pin(tile: TileAddress): Promise<Result<number, TerrainError>> {
    const { pageWords } = this.tables;
    const { page } = tile;
    for (;;) {
      const pinned = pinResident(this.tables, page);
      if (pinned !== 0) return ok(pinned);
      const word = Atomics.compareExchange(pageWords, page, PAGE.absent, PAGE.loading);
      if (word === PAGE.absent) return this.#load(tile);
      if (word === PAGE.failed) return err({ code: 'terrain.corrupt' });
      if (word === PAGE.loading) {
        await untilChanged(pageWords, page, word);
      } else if (stateOf(word) === PAGE.evicting) {
        Atomics.wait(pageWords, page, word, EVICTION_WAIT_MS);
      }
    }
  }

  /** Ends the pin of a word that `pin` gave. */
  unpin(word: number): void {
    unpin(this.tables, word);
  }

  /** Byte offset of the slot of a resident tile, or 0 for a constant one. */
  slotOf(word: number): number {
    const half = halfOf(word);
    return half < 0 ? 0 : halfOffset(this.tables, half);
  }

  /** Loads a tile whose page this worker has claimed; its slot keeps the pin that it was given with. */
  async #load(tile: TileAddress): Promise<Result<number, TerrainError>> {
    const cellBytes = cellBytesOf(tile.kind);
    const half = this.#pool.allocate(tile.page, cellBytes);
    if (half < 0) return this.#fail(tile, PAGE.absent, { code: 'terrain.pool-full' });
    let result: Result<TileLoad, TerrainError>;
    try {
      result = await this.#ask(tile, halfOffset(this.tables, half));
    } catch (cause) {
      this.#pool.release(half, cellBytes);
      this.#fail(tile, PAGE.failed, { code: 'terrain.corrupt' });
      throw cause;
    }
    if (result.ok && result.value === 'loaded') {
      return this.#publish(tile, PAGE.resident | half);
    }
    this.#pool.release(half, cellBytes);
    if (!result.ok) {
      // A full pool is a matter of the moment; the tile can be loaded later.
      const isLater = result.error.code === 'terrain.pool-full';
      return this.#fail(tile, isLater ? PAGE.absent : PAGE.failed, result.error);
    }
    // A tile in its slot was published above.
    if (result.value === 'absent' || result.value === 'loaded') {
      return this.#fail(tile, PAGE.absent, { code: 'terrain.tile-missing' });
    }
    return this.#publish(tile, PAGE.constant | result.value.constant);
  }

  /** The first source that has the tile fills the slot. */
  async #ask(tile: TileAddress, slot: number): Promise<Result<TileLoad, TerrainError>> {
    for (const source of this.#sources) {
      const result = await source.load(tile, slot);
      if (!result.ok || result.value !== 'absent') return result;
    }
    return ok('absent');
  }

  /** Makes the word visible to all and wakes who waits for it. */
  #publish(tile: TileAddress, word: number): Result<number, TerrainError> {
    const { pageWords } = this.tables;
    // THREAD: slot and columns are written; a reader that sees the word sees them too.
    Atomics.store(pageWords, tile.page, word);
    Atomics.notify(pageWords, tile.page);
    return ok(word);
  }

  #fail(tile: TileAddress, word: number, error: TerrainError): Result<never, TerrainError> {
    this.#publish(tile, word);
    return err(error);
  }
}

/** Where a patch has better heights. */
export interface PatchArea {
  /** In cells of level 0. */
  readonly col0: number;
  readonly row0: number;
  readonly cols: number;
  readonly rows: number;
  /** The finest level that it has. */
  readonly level: number;
}

/** The files of an open pack, in the order in which they are asked: patches first. */
export interface OpenGrid {
  readonly files: readonly OpenGridFile[];
  readonly patches: readonly PatchArea[];
  /** By layer kind: the finest level that the pack has everywhere. */
  readonly nativeLevels: readonly number[];
}

/**
 * The tile cache of the worker of `kernels` for the grid files of a pack.
 *
 * @throws InvariantError `terrain.no-grid` without any file.
 */
export function openTileCache(
  kernels: WorkerKernels,
  grid: OpenGrid,
  bytes: ByteSource,
): TileCache {
  const [first] = grid.files;
  if (first === undefined) throw new InvariantError('terrain.no-grid');
  const tables = sharedTables(kernels.memory);
  const map = new PageMap(first.header.frame, grid.nativeLevels);
  const tileKernels = new TileKernels(kernels);
  const pool = new TilePool(tables, kernels.workerIndex);
  return new TileCache(tables, map, pool, (pins) => {
    const heights = [
      ...grid.files.map((file) => new GridFileSource(file, tables, bytes, tileKernels)),
      new VirtualTileSource(map, tables, tileKernels, pins),
    ];
    return [
      ...(grid.patches.length === 0 ? heights : [new LayeredHeights(heights, tables)]),
      new SlopeTileSource(map, tables, tileKernels, pins),
    ];
  });
}
