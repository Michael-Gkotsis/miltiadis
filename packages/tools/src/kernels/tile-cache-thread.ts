/**
 * Entry file of a Node worker thread that loads, pins and gives back tiles of one shared pool at random
 * (M2 plan 10.4).
 *
 * @remarks
 * Owns: one thread's run: some pages that all threads want at once, then `ops` random pins held for a
 * while, with a look at the slot when a pin starts and before it ends.
 * Does not own: the cache (`@miltiadis/terrain`); starting the threads and judging the results
 * (`tile-cache-threads.test.ts`).
 * Runs in: a Node worker thread (Node 24 and 26), started from a `.ts` file by Node's type stripping.
 *
 * The tiles come from a source that writes the number of the page into its slot, so that a slot given to
 * two tiles at once is seen.
 */
import { parentPort, workerData } from 'node:worker_threads';
import { seededInts } from '@miltiadis/domain/testing';
import { ok, type GridFrame } from '@miltiadis/domain';
import {
  PageMap,
  sharedTables,
  tileBytesOf,
  TileCache,
  TilePool,
  type TileAddress,
} from '@miltiadis/terrain';
import type { WasmMemory } from '@miltiadis/terrain/kernels';

/** What each thread is told. */
export interface TileCacheJob {
  readonly memory: WasmMemory;
  readonly frame: GridFrame;
  readonly tileCols: number;
  /** Pages that every thread pins first, at the same moment. */
  readonly common: number;
  readonly ops: number;
  /** Tiles that a thread keeps pinned. */
  readonly held: number;
  /** Word 0 counts the threads, which gives each its number; word 1 the loads; word 2 who is done with the common pages. */
  readonly shared: SharedArrayBuffer;
}

/** What one thread reports. */
export interface TileCacheResult {
  /** Loads of all threads together when each had pinned the common pages. */
  readonly commonLoads: number;
  /** Looks at a pinned slot that did not hold its own tile. */
  readonly wrong: number;
  readonly refused: number;
}

const job = workerData as TileCacheJob & { gate: SharedArrayBuffer };
const shared = new Int32Array(job.shared);
const thread = Atomics.add(shared, 0, 1);
const random = seededInts(0x7069_6e73 + thread);
const tables = sharedTables(job.memory);

/** Places in a slot of 256 KiB where a tile leaves its mark; a tile of 512 KiB has them in both halves. */
const MARKS = [0, 4096, 131_072, 262_140];
const marksOf = (kind: number): number[] =>
  kind === 0 ? [...MARKS, ...MARKS.map((at) => at + tileBytesOf(1))] : MARKS;
const words = new Uint32Array(job.memory.buffer);

const cache = new TileCache(
  tables,
  new PageMap(job.frame, [0, 0, 0, 0]),
  new TilePool(tables, thread),
  () => [
    {
      async load(tile, slot) {
        Atomics.add(shared, 1, 1);
        const marks = marksOf(tile.kind);
        for (const at of marks) words[(slot + at) / 4] = 0;
        // Some loads let the other work of the thread run, as a read of a file does.
        if (random.below(4) === 0) await Promise.resolve();
        for (const at of marks) words[(slot + at) / 4] = tile.page;
        return ok('loaded');
      },
    },
  ],
);

let wrong = 0;
let refused = 0;
const look = (tile: TileAddress, word: number): void => {
  const slot = cache.slotOf(word);
  if (marksOf(tile.kind).some((at) => words[(slot + at) / 4] !== tile.page)) wrong += 1;
};
/** The tile with a number, of 16 bits for one in three. */
const tileOf = (n: number): TileAddress =>
  cache.map.tile(n % 3 === 0 ? 0 : 2, 0, 0, n % job.tileCols, (n / job.tileCols) | 0);

// A thread that only waits for another one's load has nothing to do in Node's eyes and would end; a worker
// that listens for messages, as every worker of the application does, stays.
parentPort?.on('message', () => undefined);
parentPort?.postMessage('ready');
Atomics.wait(new Int32Array(job.gate), 0, 0);

const pins: { tile: TileAddress; word: number }[] = [];
const pin = async (n: number): Promise<void> => {
  const tile = tileOf(n);
  const pinned = await cache.pin(tile);
  if (!pinned.ok) {
    refused += 1;
    return;
  }
  look(tile, pinned.value);
  pins.push({ tile, word: pinned.value });
};
const unpinFirst = (): void => {
  const first = pins.shift();
  if (first === undefined) return;
  look(first.tile, first.word);
  cache.unpin(first.word);
};

for (let n = 0; n < job.common; n += 1) await pin(n);
// THREAD: nobody gives a page back before all have it, so each was loaded once if the cache is right.
Atomics.add(shared, 2, 1);
Atomics.notify(shared, 2);
for (;;) {
  const done = Atomics.load(shared, 2);
  if (done === Atomics.load(shared, 0)) break;
  Atomics.wait(shared, 2, done, 100);
}
const commonLoads = Atomics.load(shared, 1);
Atomics.add(shared, 3, 1);
Atomics.notify(shared, 3);
for (;;) {
  const seen = Atomics.load(shared, 3);
  if (seen === Atomics.load(shared, 0)) break;
  Atomics.wait(shared, 3, seen, 100);
}

const all = job.tileCols * job.tileCols;
for (let op = 0; op < job.ops; op += 1) {
  // Three in four pins go to a tenth of the tiles, as a drag over the map does.
  await pin(random.below(4) === 0 ? random.below(all) : random.below((all / 10) | 0));
  while (pins.length > job.held) unpinFirst();
}
while (pins.length > 0) unpinFirst();
const result: TileCacheResult = { commonLoads, wrong, refused };
parentPort?.postMessage(result);
