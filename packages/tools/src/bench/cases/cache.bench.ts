/**
 * The tile pool at its limit (M2 plan 5.1, 13.1): 4,000 pins that move over 400 tiles with room for 64, so
 * that all of the time goes to finding tiles and blocks, evicting and publishing.
 *
 * @remarks
 * Owns: the walk over the tiles, the same in every process.
 * Does not own: the pool (`@miltiadis/terrain`); decoding a tile, which `tile.bench.ts` measures and which
 * takes far longer than anything here.
 * Runs in: Node 24 and 26 only.
 */
import { InvariantError } from '@miltiadis/domain';
import { seededInts } from '@miltiadis/domain/testing';
import {
  PAGE,
  pinResident,
  sharedTables,
  TilePool,
  unpin,
  type SharedTables,
} from '@miltiadis/terrain';
import { createTerrainMemory } from '@miltiadis/terrain/kernels';
import type { TimedCase } from '../registry.ts';

const PAGES = 400;
const PINS = 4000;
/** Tiles that a job holds at once. */
const HELD = 16;

interface State {
  readonly tables: SharedTables;
  readonly pool: TilePool;
  readonly walk: readonly number[];
}

const thrash: TimedCase<State> = {
  kind: 'timed',
  id: 'terrain.cache.thrash-64',
  budgetIds: ['terrain.cache.thrash-64'],
  runtime: 'node',
  kernelSet: 'none',
  unit: 'ms',
  // Which block a tile gets depends on the runs before; the pool's tests check what it does.
  expectedChecksum: null,
  setup(seed) {
    const memory = createTerrainMemory({ poolBlocks: 64, heapPages: 1 });
    if (!memory.ok) throw new InvariantError(memory.error.code);
    const tables = sharedTables(memory.value);
    const ints = seededInts(seed);
    let at = 0;
    // A drag: most tiles are near the last one.
    const walk = Array.from({ length: PINS }, () => {
      at = (at + (ints.below(8) === 0 ? ints.below(PAGES) : ints.below(24))) % PAGES;
      return at;
    });
    return Promise.resolve({ tables, pool: new TilePool(tables, 0), walk });
  },
  run({ tables, pool, walk }) {
    const held: number[] = [];
    let loads = 0;
    for (const page of walk) {
      let word = pinResident(tables, page);
      if (word === 0) {
        const half = pool.allocate(page, 2);
        if (half < 0) throw new Error('bench: the pool is full');
        word = PAGE.resident | half;
        Atomics.store(tables.pageWords, page, word);
        loads += 1;
      }
      held.push(word);
      if (held.length > HELD) unpin(tables, held.shift() ?? 0);
    }
    for (const word of held) unpin(tables, word);
    return loads;
  },
  toValue: (latencyMs) => latencyMs,
};

export const cacheCases = [thrash];
