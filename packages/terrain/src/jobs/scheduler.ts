/**
 * The side of the pool that hands in work: jobs in, outcomes out (M2 plan 4.14).
 *
 * @remarks
 * Owns: `Scheduler`: posting jobs, keeping those for which the board has no slot, waiting for the end of
 * each, and dropping what a newer request of the same stream has replaced.
 * Does not own: the order in which chunks run (`job-board.ts`); the memory of results (`work-heap.ts`),
 * which the caller releases after the outcome.
 * Runs in: the thread that holds the terrain service, the simulation worker, Node.
 *
 * THREAD: several threads may each have a scheduler on the same memory; every one frees its own slots.
 */
import { InvariantError } from '@miltiadis/domain';
import { untilChanged } from '../memory/until-changed.ts';
import {
  JOB_CLASS,
  NO_STREAM,
  type JobBoard,
  type JobOutcome,
  type JobRef,
  type JobSpec,
} from './job-board.ts';

/** How far a job is: chunks of the phase that runs, and which chunks of the last phase are done. */
export type JobProgress = ReturnType<JobBoard['progress']>;

/** A job that was handed in. */
export interface JobHandle {
  /**
   * Resolves when no worker works on the job any more. It never rejects: `cancelled` also stands for a
   * finished job that a newer one of its stream has replaced, so an old result is never shown.
   */
  readonly outcome: Promise<JobOutcome>;
  /** Undefined before the job is on the board and after its end. */
  progress(): JobProgress | undefined;
  cancel(): void;
}

interface Waiting {
  readonly spec: JobSpec;
  readonly start: (ref: JobRef) => void;
  readonly drop: () => void;
}

const CANCELLED: JobOutcome = { state: 'cancelled', status: 0 };

/** Hands jobs to the board of one memory. */
export class Scheduler {
  readonly #board: JobBoard;
  /** Jobs without a slot, in the order in which they came. */
  readonly #waiting: Waiting[] = [];
  /** The jobs on the board, each with the promise of its end. */
  readonly #running = new Map<JobRef, Promise<JobOutcome>>();
  #isWatching = false;
  #isClosed = false;

  /** A scheduler that posts on `board`. */
  constructor(board: JobBoard) {
    this.#board = board;
  }

  /**
   * Hands in a job.
   *
   * @remarks
   * An earlier job of the same stream is cancelled at once, also when this one has to wait for a slot.
   *
   * @throws InvariantError `jobs.closed` after `close`; `jobs.spec` as `JobBoard.post`.
   */
  submit(spec: JobSpec): JobHandle {
    if (this.#isClosed) throw new InvariantError('jobs.closed');
    let ref: JobRef | undefined;
    let settle: (outcome: JobOutcome) => void = () => undefined;
    const outcome = new Promise<JobOutcome>((resolve) => {
      settle = resolve;
    });
    if (spec.stream !== NO_STREAM) this.#dropWaiting((item) => item.spec.stream === spec.stream);
    const start = (posted: JobRef): void => {
      ref = posted;
      const followed = this.#follow(posted);
      this.#running.set(posted, followed);
      void followed.then((result) => {
        ref = undefined;
        settle(result);
      });
    };
    const item: Waiting = {
      spec,
      start,
      drop: () => {
        settle(CANCELLED);
      },
    };
    const posted = this.#board.post(spec);
    if (posted === undefined) {
      if (spec.stream !== NO_STREAM) this.#board.cancelStream(spec.stream);
      this.#waiting.push(item);
      this.#watch();
    } else {
      start(posted);
    }
    return {
      outcome,
      progress: () => (ref === undefined ? undefined : this.#board.progress(ref)),
      cancel: () => {
        if (ref === undefined) {
          this.#dropWaiting((other) => other === item);
          return;
        }
        this.#board.close(ref);
        this.#board.wakeAll();
      },
    };
  }

  /** Cancels all jobs of a stream, those of other threads among them. */
  cancelStream(stream: number): void {
    this.#dropWaiting((item) => item.spec.stream === stream);
    this.#board.cancelStream(stream);
  }

  /** Jobs without a slot. */
  get waiting(): number {
    return this.#waiting.length;
  }

  /** How many workers take chunks from now on; a worker that is above it stops after its chunk. */
  setConcurrency(workers: number): void {
    this.#board.setWorkers(workers);
  }

  /** Cancels what this scheduler handed in and waits for its end. */
  async cancelAll(): Promise<void> {
    this.#dropWaiting(() => true);
    for (const ref of this.#running.keys()) this.#board.close(ref);
    this.#board.wakeAll();
    await Promise.all(this.#running.values());
  }

  /** Cancels what this scheduler handed in, waits for its end and stops the workers. */
  async close(): Promise<void> {
    this.#isClosed = true;
    await this.cancelAll();
    this.#board.stop();
  }

  async #ended(ref: JobRef): Promise<JobOutcome> {
    const { words, index } = this.#board.stateWord(ref);
    for (;;) {
      const state = Atomics.load(words, index);
      const outcome = this.#board.outcome(ref);
      if (outcome !== undefined) return outcome;
      await untilChanged(words, index, state);
    }
  }

  async #follow(ref: JobRef): Promise<JobOutcome> {
    const outcome = await this.#ended(ref);
    const isOld = this.#board.isSuperseded(ref);
    this.#running.delete(ref);
    this.#board.free(ref);
    if (!this.#postWaiting()) this.#watch();
    return outcome.state === 'done' && isOld ? CANCELLED : outcome;
  }

  /** Gives a free slot to the most urgent job that waits. False when it has to go on waiting. */
  #postWaiting(): boolean {
    const next = this.#waiting.reduce<Waiting | undefined>(
      (best, item) =>
        best === undefined || JOB_CLASS[item.spec.class] < JOB_CLASS[best.spec.class] ? item : best,
      undefined,
    );
    if (next === undefined) return true;
    const posted = this.#board.post(next.spec);
    if (posted === undefined) return false;
    this.#waiting.splice(this.#waiting.indexOf(next), 1);
    next.start(posted);
    return true;
  }

  /** While jobs wait and none of ours is on the board, slots come free only by other threads. */
  #watch(): void {
    if (this.#isWatching) return;
    this.#isWatching = true;
    void (async () => {
      const { words, index } = this.#board.wakeWord;
      while (this.#waiting.length > 0 && this.#running.size === 0) {
        const seen = Atomics.load(words, index);
        if (!this.#postWaiting()) await untilChanged(words, index, seen);
      }
      this.#isWatching = false;
    })();
  }

  #dropWaiting(isDropped: (item: Waiting) => boolean): void {
    for (const item of this.#waiting.filter(isDropped)) {
      this.#waiting.splice(this.#waiting.indexOf(item), 1);
      item.drop();
    }
  }
}
