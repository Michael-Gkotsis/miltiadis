import { gridFrameOf } from '@miltiadis/domain';
import { poolUse, sharedTables } from '@miltiadis/terrain';
import { createTerrainMemory } from '@miltiadis/terrain/kernels';
import { expect, test } from 'vitest';
import { runThreads } from './kernel-threads.ts';
import type { TileCacheJob, TileCacheResult } from './tile-cache-thread.ts';

const THREADS = 3;
const TILE_COLS = 20;
const COMMON = 12;

// `slow` (test-strategy Rule 4): about 2 s for a million pins in three threads; the race that it looks for
// needs that many (M2 plan 10.4).
test(
  'three threads that want the same tiles load each once, and a million random pins never see a slot that was given away',
  { tags: ['determinism', 'slow'] },
  async () => {
    const memory = createTerrainMemory({ poolBlocks: 64, heapPages: 1 });
    if (!memory.ok) throw new Error(memory.error.code);
    const frame = gridFrameOf(
      {
        utmZone: 34,
        hemisphere: 'N',
        originEastingM: 740_000,
        originNorthingM: 4_260_000,
        widthM: TILE_COLS * 512,
        heightM: TILE_COLS * 512,
      } as Parameters<typeof gridFrameOf>[0],
      1000,
    );
    const shared = new SharedArrayBuffer(16);
    const job: TileCacheJob = {
      memory: memory.value,
      frame,
      tileCols: TILE_COLS,
      common: COMMON,
      ops: 333_334,
      held: 8,
      shared,
    };
    const results = await runThreads<TileCacheResult>(
      new URL('./tile-cache-thread.ts', import.meta.url),
      THREADS,
      { ...job },
    );
    const right: TileCacheResult = { commonLoads: COMMON, wrong: 0, refused: 0 };
    expect(results).toEqual([right, right, right]);

    // More loads than tiles: tiles were given back and loaded again, which is what is under test.
    const [, loads = 0] = new Int32Array(shared);
    expect(loads).toBeGreaterThan(10 * TILE_COLS * TILE_COLS);
    const tables = sharedTables(memory.value);
    expect(poolUse(tables).pinnedBytes).toBe(0);
    expect(tables.blocks.every((word, i) => i % 4 < 2 || word === 0)).toBe(true);
  },
);
