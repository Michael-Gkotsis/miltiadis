/**
 * Entry file of a Node worker thread that works for a pool on one job board (M2 plan 4.14, 10.4).
 *
 * @remarks
 * Owns: the job of the stress test: each chunk counts itself in its own word and looks whether the phase
 * before it is complete.
 * Does not own: the board and the loop (`@miltiadis/terrain`); handing in jobs and judging the counts
 * (`job-pool-threads.test.ts`).
 * Runs in: a Node worker thread (Node 24 and 26), started from a `.ts` file by Node's type stripping.
 */
import { parentPort, workerData } from 'node:worker_threads';
import { JobBoard, runWorker, type JobHandler } from '@miltiadis/terrain';
import { PHASE_WORDS, RELEASED_WORD, WORDS_PER_JOB, type JobPoolData } from './job-pool-layout.ts';

const data = workerData as JobPoolData;
const counts = new Int32Array(data.counts);
const faults = new Int32Array(data.faults);
const params = new Int32Array(data.memory.buffer);

/** The parameters are the job's number and the chunks of its phases. */
const handler: JobHandler = {
  run({ job, phase, chunk }) {
    const at = job.paramsOffset / 4;
    const row = (params[at] ?? 0) * WORDS_PER_JOB;
    if (phase > 0) {
      const before = params[at + phase] ?? 0;
      for (let i = 0; i < before; i += 1) {
        if (Atomics.load(counts, row + (phase - 1) * PHASE_WORDS + i) !== 1)
          Atomics.add(faults, 0, 1);
      }
    }
    Atomics.add(counts, row + phase * PHASE_WORDS + chunk, 1);
    return 0;
  },
  release(job) {
    const row = (params[job.paramsOffset / 4] ?? 0) * WORDS_PER_JOB;
    Atomics.add(counts, row + RELEASED_WORD, 1);
  },
};

// A worker that sleeps on the board has nothing to do in Node's eyes; one that listens for messages stays.
parentPort?.on('message', () => undefined);
await runWorker(new JobBoard(data.memory), {
  worker: data.worker,
  handlers: new Map([[1, handler]]),
});
parentPort?.close();
