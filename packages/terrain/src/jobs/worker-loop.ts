/**
 * What a worker of the pool does all day: take a chunk, run it, look again, sleep (M2 plan 4.14).
 *
 * @remarks
 * Owns: `runWorker`, and what a kind of job gives it (`JobHandler`).
 * Does not own: the board (`job-board.ts`); making threads, which the application and the tools do in
 * their own way; the kernels.
 * Runs in: terrain workers; the thread of the caller for a pool without workers.
 *
 * THREAD: the loop sleeps without blocking its thread, so messages are heard while there is no work.
 */
import { untilChanged } from '../memory/until-changed.ts';
import type { Chunk, JobBoard, JobView } from './job-board.ts';

/** The status of a chunk whose handler threw. The kernels' own are small numbers. */
export const STATUS_THREW = 0x7fff_ffff;
/** The status of a chunk of a kind that the worker does not know. */
export const STATUS_NO_HANDLER = 0x7fff_fffe;

/** How one kind of job runs. */
export interface JobHandler {
  /** Runs one chunk, writes its results to their fixed place and returns the kernel's status, 0 for good. */
  run(chunk: Chunk): number | Promise<number>;
  /**
   * Runs once when the job is over, done or not, on any one worker, before its submitter hears of it: the
   * place to give back pins.
   */
  release?(job: JobView): void;
}

/** What a worker is told. */
export interface WorkerOptions {
  /** Its number, from 0. A worker whose number is not below the pool's setting sleeps. */
  readonly worker: number;
  /** By the job's number of its kind. */
  readonly handlers: ReadonlyMap<number, JobHandler>;
  /** Hears of what a handler threw; the job fails. */
  readonly onError?: (error: unknown, job: JobView) => void;
  /** Lets other work of the thread run after each chunk. A pool on the caller's own thread needs it. */
  readonly pause?: () => Promise<void>;
}

/** Takes chunks from the board until the pool is stopped. */
export async function runWorker(board: JobBoard, options: WorkerOptions): Promise<void> {
  const { worker, handlers, onError, pause } = options;
  const end = (job: JobView): void => {
    try {
      handlers.get(job.kind)?.release?.(job);
    } catch (error) {
      onError?.(error, job);
    }
    board.finish(job);
  };
  const run = async (chunk: Chunk): Promise<number> => {
    const handler = handlers.get(chunk.job.kind);
    if (handler === undefined) return STATUS_NO_HANDLER;
    try {
      return await handler.run(chunk);
    } catch (error) {
      onError?.(error, chunk.job);
      return STATUS_THREW;
    }
  };

  const { words, index } = board.wakeWord;
  while (!board.isStopped()) {
    // THREAD: read before the look, so a job that comes after the look changes it and the sleep ends at once.
    const seen = Atomics.load(words, index);
    for (let job = board.sweep(); job !== undefined; job = board.sweep()) end(job);
    const chunk = board.mayWork(worker) ? board.claim() : undefined;
    if (chunk === undefined) {
      await untilChanged(words, index, seen);
      continue;
    }
    if (board.complete(chunk, await run(chunk))) end(chunk.job);
    if (pause !== undefined) await pause();
  }
}
