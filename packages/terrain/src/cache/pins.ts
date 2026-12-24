/**
 * Pins: how a kernel keeps a tile in its slot while it reads it (M2 plan 3.5, 9.3).
 *
 * @remarks
 * Owns: `pinResident` and `unpin`.
 * Does not own: eviction, the partner of the protocol (`tryEvict` in `tile-pool.ts`); loading a tile that
 * is not there (`tile-cache.ts`).
 * Runs in: terrain workers, the simulation worker, Node. No DOM, no Node imports.
 */
import { BLOCK_ENTRY } from '@miltiadis/domain/layout';
import { PAGE, payloadOf, stateOf, type SharedTables } from './page-table.ts';

/** Words of a row of the block table. */
export const BLOCK_WORDS: number = BLOCK_ENTRY.BYTES / 4;
/** Word of a row where the pins of the first half stand; those of the second follow. */
const PINS = BLOCK_ENTRY.pinsA / 4;

/** The place in `blocks` of the pins of half block `half`. */
export const pinsAt = (half: number): number => (half >>> 1) * BLOCK_WORDS + PINS + (half & 1);

/**
 * Pins the tile of `page` if it is resident, so that eviction cannot free its slot.
 *
 * @remarks
 * Lock-free. O(1) apart from retries, which happen only when an eviction of the same tile runs at the
 * same moment.
 * @returns The word of the page: resident and pinned, or constant, which needs no pin; 0 when the tile
 * must be loaded first.
 */
export function pinResident(tables: SharedTables, page: number): number {
  for (;;) {
    // THREAD: any terrain worker or the simulation worker may call this. Words and pins are written
    // through Atomics only; the scheduler's thread never pins.
    const word = Atomics.load(tables.pageWords, page);
    const state = stateOf(word);
    if (state === PAGE.constant) return word;
    if (state !== PAGE.resident) return 0;
    const half = payloadOf(word);
    Atomics.add(tables.blocks, pinsAt(half), 1);
    // INVARIANT: read again after our own write. `tryEvict` changes the word first and reads the pins
    // second, so with sequentially consistent Atomics either it sees our pin and backs off, or we see
    // its word here and undo. Tests: `tile-pool.property.test.ts`, and the threads of
    // `packages/tools/src/kernels/tile-cache-threads.test.ts`.
    if (Atomics.load(tables.pageWords, page) === word) {
      tables.referenced[half >>> 1] = 1; // a hint for the clock; a lost write costs one extra sweep
      return word;
    }
    Atomics.sub(tables.blocks, pinsAt(half), 1);
  }
}

/** Ends one pin on the tile whose word `pinResident` or `TileCache.pin` gave. */
export function unpin(tables: SharedTables, word: number): void {
  if (stateOf(word) === PAGE.resident) Atomics.sub(tables.blocks, pinsAt(payloadOf(word)), 1);
}
