import { once } from 'node:events';
import { Worker } from 'node:worker_threads';
import { seededInts } from '@miltiadis/domain/testing';
import { JobBoard, NO_STREAM, Scheduler } from '@miltiadis/terrain';
import { createTerrainMemory } from '@miltiadis/terrain/kernels';
import { expect, test } from 'vitest';
import { PHASE_WORDS, RELEASED_WORD, WORDS_PER_JOB, type JobPoolData } from './job-pool-layout.ts';

const THREADS = 3;
const JOBS = 6000;
/** Jobs that are handed in and not yet over: more than the board has slots, so slots are used again. */
const AT_ONCE = 90;

// `slow` (test-strategy Rule 4): about 1 s for 6,000 jobs of up to four phases; races between the end of a
// job and the next use of its slot need that many (M2 plan 10.4).
test(
  'three threads run every chunk of 6,000 jobs once and in order of the phases, also while jobs are cancelled',
  { tags: ['determinism', 'slow'] },
  async () => {
    const memory = createTerrainMemory({ poolBlocks: 1, heapPages: 1 });
    if (!memory.ok) throw new Error(memory.error.code);
    const counts = new SharedArrayBuffer(JOBS * WORDS_PER_JOB * 4);
    const faults = new SharedArrayBuffer(4);
    const workers = Array.from({ length: THREADS }, (_, worker) => {
      const workerData: JobPoolData = { memory: memory.value, worker, counts, faults };
      return new Worker(new URL('./job-pool-thread.ts', import.meta.url), { workerData });
    });
    const exits = workers.map((worker) => once(worker, 'exit'));
    const scheduler = new Scheduler(new JobBoard(memory.value));
    scheduler.setConcurrency(THREADS);

    const random = seededInts(0x706f_6f6c);
    const params = new Int32Array(memory.value.buffer);
    const seen = new Int32Array(counts);
    let done = 0;
    let wrong = 0;
    const runOne = async (n: number): Promise<void> => {
      const chunks = Array.from({ length: 1 + random.below(4) }, () => 1 + random.below(12));
      const handle = scheduler.submit({
        kind: 1,
        class: random.below(8) === 0 ? 'background' : 'interactive',
        // A quarter of the jobs replace each other on three streams, as requests during a drag do.
        stream: random.below(4) === 0 ? 1 + random.below(3) : NO_STREAM,
        chunks,
        writeParams: (offset) => {
          params.set([n, ...chunks], offset / 4);
        },
      });
      if (random.below(16) === 0) handle.cancel();
      const { state } = await handle.outcome;
      const row = seen.subarray(n * WORDS_PER_JOB, (n + 1) * WORDS_PER_JOB);
      const isWhole = chunks.every((count, phase) =>
        row
          .subarray(phase * PHASE_WORDS, phase * PHASE_WORDS + count)
          .every((times) => times === 1),
      );
      const isTwice = row.some((times) => times > 1);
      // A job that was cancelled before it reached the board is released by nobody.
      const isReleased = row[RELEASED_WORD] === 1 || row.every((times) => times === 0);
      if (state === 'done') done += 1;
      if (isTwice || !isReleased || (state === 'done' && !isWhole) || state === 'failed')
        wrong += 1;
    };
    let next = 0;
    const line = async (): Promise<void> => {
      while (next < JOBS) await runOne(next++);
    };
    await Promise.all(Array.from({ length: AT_ONCE }, line));
    // Nothing runs after the outcome was told.
    const after = seen.slice();
    await scheduler.close();
    await Promise.all(exits);

    expect({ wrong, faults: new Int32Array(faults)[0] }).toEqual({ wrong: 0, faults: 0 });
    expect(seen).toEqual(after);
    expect(done).toBeGreaterThan(JOBS / 2);
    expect(done).toBeLessThan(JOBS);
  },
);
