import { seededInts } from '@miltiadis/domain/testing';
import { expect, test } from 'vitest';
import { createTerrainMemory } from '../kernels/index.ts';
import { JobBoard, type Chunk, type JobRef, type JobSpec } from './job-board.ts';

/** A job as it should be. */
interface Model {
  readonly ref: JobRef;
  readonly spec: JobSpec;
  phase: number;
  next: number;
  done: number;
  /** A newer job of its stream came; it closes when a worker next looks. */
  isStale: boolean;
  isClosed: boolean;
  status: number;
}

const CLASSES = ['interactive', 'simulation', 'background'] as const;

test(
  'the board gives each chunk once, the most urgent job first, a phase after the one before it, and ends each job once',
  { tags: ['determinism'] },
  () => {
    const memory = createTerrainMemory({ poolBlocks: 1, heapPages: 1 });
    if (!memory.ok) throw new Error(memory.error.code);
    const board = new JobBoard(memory.value);
    const random = seededInts(0x6a6f_6273);
    const jobs: Model[] = [];
    const held: Chunk[] = [];
    let ends = 0;

    const modelOf = (ref: JobRef): Model => {
      const found = jobs.find((job) => job.ref.slot === ref.slot && job.ref.use === ref.use);
      if (found === undefined) throw new Error('a chunk of no job');
      return found;
    };
    /** Ends a job in the model and on the board, and gives its slot back. */
    const end = (job: Model): void => {
      ends += 1;
      board.finish(job.ref);
      const state = job.status !== 0 ? 'failed' : job.isClosed ? 'cancelled' : 'done';
      expect(board.outcome(job.ref)).toEqual({ state, status: job.status });
      if (state === 'done') {
        const { mask, done } = board.progress(job.ref);
        const set = [...mask].join('');
        expect(done).toBe(job.spec.chunks.at(-1));
        expect(set).not.toBe('0000');
      }
      board.free(job.ref);
      jobs.splice(jobs.indexOf(job), 1);
    };
    const isIdleClosed = (job: Model): boolean => job.isClosed && job.done === job.next;

    for (let step = 0; step < 6000; step += 1) {
      const pick = random.below(16);
      if (pick < 2) {
        const spec: JobSpec = {
          kind: random.below(256),
          class: CLASSES[random.below(3)] ?? 'interactive',
          stream: random.below(4),
          chunks: Array.from({ length: 1 + random.below(4) }, () => 1 + random.below(5)),
        };
        const ref = board.post(spec);
        expect(ref === undefined).toBe(jobs.length === 64);
        if (ref === undefined) continue;
        if (spec.stream !== 0) {
          for (const job of jobs) job.isStale ||= job.spec.stream === spec.stream;
        }
        const fresh = { phase: 0, next: 0, done: 0, isStale: false, isClosed: false, status: 0 };
        jobs.push({ ref, spec, ...fresh });
      } else if (pick < 8) {
        // A worker drops what is stale before it takes a chunk.
        for (const job of jobs) job.isClosed ||= job.isStale;
        for (let job = board.sweep(); job !== undefined; job = board.sweep()) {
          const model = modelOf(job);
          expect(isIdleClosed(model)).toBe(true);
          end(model);
        }
        expect(jobs.some(isIdleClosed)).toBe(false);
        const isBackgroundBusy = held.some((chunk) => chunk.isBackground);
        const open = jobs.filter(
          (job) =>
            !job.isClosed &&
            job.next < (job.spec.chunks[job.phase] ?? 0) &&
            !(isBackgroundBusy && job.spec.class === 'background'),
        );
        // Jobs stand in the order in which they came.
        const expected = CLASSES.flatMap((name) =>
          open.filter((job) => job.spec.class === name),
        )[0];
        const chunk = board.claim();
        if (expected === undefined) {
          expect(chunk).toBeUndefined();
          continue;
        }
        expect(chunk).toMatchObject({
          job: { ...expected.ref, kind: expected.spec.kind },
          phase: expected.phase,
          chunk: expected.next,
          count: expected.spec.chunks[expected.phase],
        });
        expected.next += 1;
        if (chunk !== undefined) held.push(chunk);
      } else if (pick < 14) {
        const [chunk] = held.splice(random.below(held.length + 1), 1);
        if (chunk === undefined) continue;
        const job = modelOf(chunk.job);
        const status = random.below(40) === 0 ? 7 : 0;
        const isOver = board.complete(chunk, status);
        job.done += 1;
        if (status !== 0) {
          job.status ||= status;
          job.isClosed = true;
        }
        const isPhaseDone = !job.isClosed && job.done === job.spec.chunks[job.phase];
        const isLast = job.phase === job.spec.chunks.length - 1;
        if (isOver) {
          expect(job.done === job.next && (job.isClosed || isPhaseDone)).toBe(true);
          end(job);
        } else {
          expect(isPhaseDone && isLast).toBe(false);
          if (isPhaseDone) Object.assign(job, { phase: job.phase + 1, next: 0, done: 0 });
        }
      } else if (pick === 14) {
        const job = jobs[random.below(jobs.length + 1)];
        if (job === undefined) continue;
        board.close(job.ref);
        job.isClosed = true;
      } else {
        // A reference to a job that is gone closes nothing.
        const job = jobs[random.below(jobs.length + 1)];
        if (job !== undefined) board.close({ ...job.ref, use: (job.ref.use + 1023) & 1023 });
      }
    }
    expect(ends).toBeGreaterThan(300);
  },
);
