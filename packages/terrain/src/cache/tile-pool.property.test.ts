import { seededInts } from '@miltiadis/domain/testing';
import { expect, test } from 'vitest';
import { createSmallestMemory } from '../memory/create-memory.ts';
import { PAGE, sharedTables } from './page-table.ts';
import { pinResident, unpin } from './pins.ts';
import { halfOf, poolUse, resetPages, TilePool } from './tile-pool.ts';

const BLOCKS = 8;
const PAGES = 40;
const HALF_BYTES = 262_144;

test(
  'the pool gives no half block to two tiles, never one that is pinned, and refuses a tile only when every block has a pin',
  { tags: ['determinism'] },
  () => {
    const tables = sharedTables(createSmallestMemory());
    const pool = new TilePool(tables, 0);
    const random = seededInts(11);
    /** The model: the halves of each resident page, and the pins that are held. */
    const resident = new Map<number, number[]>();
    const pins: { page: number; word: number }[] = [];
    const isWide = (page: number): boolean => page % 3 === 0;
    const isPinned = (page: number): boolean => pins.some((pin) => pin.page === page);
    const seen = { evicted: 0, refused: 0, shared: 0 };

    for (let step = 0; step < 6000; step += 1) {
      const page = random.below(PAGES);
      const word = pinResident(tables, page);
      expect(word !== 0).toBe(resident.has(page));
      if (word !== 0) {
        expect(halfOf(word)).toBe(resident.get(page)?.[0]);
        pins.push({ page, word });
      } else {
        const cellBytes = isWide(page) ? 2 : 1;
        const half = pool.allocate(page, cellBytes);
        // Whoever lost its slot was not pinned, and its page is absent again.
        for (const [other] of [...resident]) {
          if (tables.pageWords[other] !== PAGE.absent) continue;
          expect(isPinned(other)).toBe(false);
          resident.delete(other);
          seen.evicted += 1;
        }
        const taken = new Set([...resident.values()].flat());
        if (half < 0) {
          seen.refused += 1;
          const pinned = new Set(pins.flatMap((pin) => resident.get(pin.page) ?? []));
          const isFull = (block: number): boolean =>
            cellBytes === 2
              ? pinned.has(2 * block) || pinned.has(2 * block + 1)
              : pinned.has(2 * block) && pinned.has(2 * block + 1);
          expect(Array.from({ length: BLOCKS }, (_, block) => isFull(block))).not.toContain(false);
        } else {
          const halves = isWide(page) ? [half, half + 1] : [half];
          expect(halves.some((at) => taken.has(at))).toBe(false);
          if (!isWide(page) && taken.has(half ^ 1)) seen.shared += 1;
          const loaded = PAGE.resident | half;
          Atomics.store(tables.pageWords, page, loaded);
          resident.set(page, halves);
          pins.push({ page, word: loaded });
        }
      }
      // Longer and shorter times with many pins, so that the pool is now full of them and now not.
      const most = step % 1000 < 300 ? 14 : 4;
      while (pins.length > most) {
        const [pin] = pins.splice(random.below(pins.length), 1);
        if (pin !== undefined) unpin(tables, pin.word);
      }
      const pinnedHalves = new Set(pins.flatMap((pin) => resident.get(pin.page) ?? [])).size;
      expect(poolUse(tables)).toEqual({
        usedBytes: [...resident.values()].flat().length * HALF_BYTES,
        pinnedBytes: pinnedHalves * HALF_BYTES,
      });
    }
    expect(seen.evicted).toBeGreaterThan(1000);
    expect(seen.refused).toBeGreaterThan(10);
    expect(seen.shared).toBeGreaterThan(100);

    expect(resetPages(tables)).toBe(false);
    for (const { word } of pins) unpin(tables, word);
    expect(resetPages(tables)).toBe(true);
    expect(poolUse(tables)).toEqual({ usedBytes: 0, pinnedBytes: 0 });
    expect(Array.from({ length: PAGES }, (_, page) => pinResident(tables, page))).not.toContain(1);
    expect(tables.pageWords.subarray(0, PAGES).every((word) => word === PAGE.absent)).toBe(true);
  },
);
