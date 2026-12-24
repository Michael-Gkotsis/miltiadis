/**
 * What the threads of the pool's stress test and the test itself share.
 *
 * @remarks
 * Owns: the words in which chunks count themselves, and what a thread is told.
 * Does not own: the threads (`job-pool-thread.ts`), the test (`job-pool-threads.test.ts`).
 * Runs in: Node 24 and 26 only.
 */
import type { WasmMemory } from '@miltiadis/terrain/kernels';

/** Words that a job has in `counts`: one for each chunk of each of its phases, and one for its end. */
export const WORDS_PER_JOB = 64;
/** Chunks of one phase at most. */
export const PHASE_WORDS = 16;
/** The word that counts how often the job was released. */
export const RELEASED_WORD = 63;

/** What each thread is told. */
export interface JobPoolData {
  readonly memory: WasmMemory;
  readonly worker: number;
  /** `WORDS_PER_JOB` words for each job. */
  readonly counts: SharedArrayBuffer;
  /** Word 0 counts chunks that ran before the phase in front of them was complete. */
  readonly faults: SharedArrayBuffer;
}
