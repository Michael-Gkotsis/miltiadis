/**
 * The tile pool: blocks of 512 KiB that hold one tile of 16 bits or two of 8 bits, given back by a clock
 * (M2 plan 3.5; PERF-TER-01).
 *
 * @remarks
 * Owns: handing out half blocks, evicting, and emptying the pool when a pack is opened.
 * Does not own: pins of readers (`pins.ts`); what is loaded into a slot (`tile-cache.ts`).
 * Runs in: terrain workers, Node. Not in a browser's main thread, where waiting is not allowed.
 *
 * THREAD: owners change only under `poolLock`, which is held for a sweep of the block table and never
 * across a kernel call or an `await`. Pins change at any time, by `Atomics`.
 */
import { BLOCK_ENTRY, SIZES } from '@miltiadis/domain/layout';
import { PAGE, payloadOf, stateOf, type SharedTables } from './page-table.ts';
import { BLOCK_WORDS, pinsAt } from './pins.ts';

const OWNER = BLOCK_ENTRY.ownerA / 4;

/** Rounds of the clock: one that clears the hints, one that evicts, one for tiles used meanwhile. */
const ROUNDS = 3;

/** Runs `section`, which must not wait, while no other worker is in one. */
function locked<T>({ lock }: SharedTables, section: () => T): T {
  // THREAD: a woken or timed-out worker always tries the exchange again, so a missed notify costs 1 ms.
  while (Atomics.compareExchange(lock, 0, 0, 1) !== 0) Atomics.wait(lock, 0, 1, 1);
  try {
    return section();
  } finally {
    Atomics.store(lock, 0, 0);
    Atomics.notify(lock, 0, 1);
  }
}

/** The page index + 1 of the tile in half block `half`, or 0. Under the lock. */
const ownerOf = ({ blocks }: SharedTables, half: number): number =>
  blocks[(half >>> 1) * BLOCK_WORDS + OWNER + (half & 1)] ?? 0;

/** Whether one tile of 16 bits has both halves of a block. Under the lock. */
const isWhole = (tables: SharedTables, block: number): boolean => {
  const owner = ownerOf(tables, 2 * block);
  return owner !== 0 && owner === ownerOf(tables, 2 * block + 1);
};

function setOwner({ blocks }: SharedTables, half: number, isWide: boolean, owner: number): void {
  const at = (half >>> 1) * BLOCK_WORDS + OWNER;
  blocks[at + (half & 1)] = owner;
  if (isWide) blocks[at + 1] = owner;
}

/**
 * Frees the half block, or the whole block of a tile of 16 bits, unless the tile is pinned or being
 * loaded. Under the lock.
 */
function tryEvict(tables: SharedTables, half: number): boolean {
  const { pageWords, blocks } = tables;
  const owner = ownerOf(tables, half);
  if (owner === 0) return true;
  const page = owner - 1;
  const isWide = isWhole(tables, half >>> 1);
  const first = isWide ? half & ~1 : half;
  const word = PAGE.resident | first;
  // INVARIANT: the word changes first and the pins are read second; `pinResident` does the reverse, so one
  // of the two always sees the other. A page that is being loaded has another word and is left alone.
  if (Atomics.compareExchange(pageWords, page, word, PAGE.evicting | first) !== word) return false;
  if (Atomics.load(blocks, pinsAt(first)) !== 0) {
    Atomics.store(pageWords, page, word);
    return false;
  }
  setOwner(tables, first, isWide, 0);
  Atomics.store(pageWords, page, PAGE.absent);
  return true;
}

/** The hands out of slots of one worker. */
export class TilePool {
  readonly #tables: SharedTables;
  /** The block that the clock looks at next. Each worker has its own hand; the hints are shared. */
  #hand: number;

  /** The pool of `tables` for one worker; its hand starts in the worker's share of the blocks. */
  constructor(tables: SharedTables, workerIndex: number) {
    this.#tables = tables;
    this.#hand = ((workerIndex * tables.poolBlocks) / SIZES.workerCapacity) | 0;
  }

  /**
   * A slot for `page`, which this worker has claimed, with one pin on it; -1 when every block is pinned.
   *
   * @remarks
   * Cost: one look at each block for a free one, then up to three rounds of the clock.
   * PERF: a full pool of 4,096 blocks takes about 12 µs, against 1.5 to 3.5 ms for the decoding that follows.
   * Bench: terrain.cache.thrash-64.
   */
  allocate(page: number, cellBytes: 1 | 2): number {
    const tables = this.#tables;
    return locked(tables, () => {
      const isWide = cellBytes === 2;
      let half = this.#free(isWide);
      if (half < 0) half = this.#sweep(isWide);
      if (half < 0) return -1;
      setOwner(tables, half, isWide, page + 1);
      // THREAD: added, not stored: a reader that lost a race with the last eviction may still have to take
      // its pin back.
      Atomics.add(tables.blocks, pinsAt(half), 1);
      tables.referenced[half >>> 1] = 1;
      return half;
    });
  }

  /** Gives back a slot whose page was never published, and its pin. */
  release(half: number, cellBytes: 1 | 2): void {
    const tables = this.#tables;
    locked(tables, () => {
      setOwner(tables, half, cellBytes === 2, 0);
      Atomics.sub(tables.blocks, pinsAt(half), 1);
    });
  }

  /** A free block; for a tile of 8 bits, first the free half beside another one. Under the lock. */
  #free(isWide: boolean): number {
    const tables = this.#tables;
    let empty = -1;
    for (let block = 0; block < tables.poolBlocks; block += 1) {
      const isFreeA = ownerOf(tables, 2 * block) === 0;
      const isFreeB = ownerOf(tables, 2 * block + 1) === 0;
      if (isFreeA && isFreeB) {
        if (isWide) return 2 * block;
        if (empty < 0) empty = 2 * block;
      } else if (!isWide && isFreeA !== isFreeB) {
        return isFreeA ? 2 * block : 2 * block + 1;
      }
    }
    return empty;
  }

  /** Evicts what was not used since the hand last passed. Under the lock. */
  #sweep(isWide: boolean): number {
    const tables = this.#tables;
    for (let step = 0; step < ROUNDS * tables.poolBlocks; step += 1) {
      const block = this.#hand;
      this.#hand = (block + 1) % tables.poolBlocks;
      if (tables.referenced[block] === 1) {
        tables.referenced[block] = 0;
        continue;
      }
      const isFreeA = tryEvict(tables, 2 * block);
      if (!isWide && isFreeA) return 2 * block;
      const isFreeB = tryEvict(tables, 2 * block + 1);
      if (!isWide && isFreeB) return 2 * block + 1;
      if (isFreeA && isFreeB) return 2 * block;
    }
    return -1;
  }
}

/** The bytes of the pool that hold tiles, and those of them that are pinned. */
export function poolUse(tables: SharedTables): { usedBytes: number; pinnedBytes: number } {
  return locked(tables, () => {
    let used = 0;
    let pinned = 0;
    for (let half = 0; half < 2 * tables.poolBlocks; half += 1) {
      if (ownerOf(tables, half) === 0) continue;
      used += 1;
      const first = isWhole(tables, half >>> 1) ? half & ~1 : half;
      if (Atomics.load(tables.blocks, pinsAt(first)) !== 0) pinned += 1;
    }
    const halfBytes = SIZES.poolBlockBytes / 2;
    return { usedBytes: used * halfBytes, pinnedBytes: pinned * halfBytes };
  });
}

/**
 * Empties the pool and makes every page absent, before another pack is opened.
 *
 * @returns False, with nothing changed, while a tile is pinned or being loaded.
 */
export function resetPages(tables: SharedTables): boolean {
  const { pageWords, blocks, referenced, poolBlocks } = tables;
  return locked(tables, () => {
    for (let half = 0; half < 2 * poolBlocks; half += 1) {
      if (Atomics.load(blocks, pinsAt(half)) !== 0) return false;
    }
    // THREAD: the caller has ended every job, so nothing pins between the look above and the clearing.
    for (let page = 0; page < pageWords.length; page += 1) {
      if (pageWords[page] !== 0) Atomics.store(pageWords, page, PAGE.absent);
    }
    blocks.fill(0);
    referenced.fill(0);
    return true;
  });
}

/** Whether a word names a slot, and which: its half block, or -1. */
export const halfOf = (word: number): number =>
  stateOf(word) === PAGE.resident ? payloadOf(word) : -1;
