import { expect, test } from 'vitest';
import { createTerrainMemory } from '../kernels/index.ts';
import { JobBoard, NO_STREAM, type JobSpec, type JobView } from './job-board.ts';
import { Scheduler } from './scheduler.ts';
import { runWorker, STATUS_THREW, type JobHandler } from './worker-loop.ts';

/** A pool of `workers` loops on this thread that writes down each chunk as `kind:phase.chunk`. */
const poolOf = (workers: number, onChunk: (name: string) => void = () => undefined) => {
  const memory = createTerrainMemory({ poolBlocks: 1, heapPages: 1 });
  if (!memory.ok) throw new Error(memory.error.code);
  const board = new JobBoard(memory.value);
  const scheduler = new Scheduler(board);
  const ran: string[] = [];
  const released: number[] = [];
  const handler: JobHandler = {
    run({ job, phase, chunk }) {
      const name = `${String(job.kind)}:${String(phase)}.${String(chunk)}`;
      ran.push(name);
      onChunk(name);
      return 0;
    },
    release: (job: JobView) => released.push(job.kind),
  };
  const handlers = new Map([1, 2, 3].map((kind) => [kind, handler]));
  const loops = Array.from({ length: workers }, (_, worker) =>
    runWorker(board, { worker, handlers, pause: () => Promise.resolve() }),
  );
  scheduler.setConcurrency(workers);
  return { scheduler, board, ran, released, handlers, loops };
};
const job = (kind: number, more: Partial<JobSpec> = {}): JobSpec => ({
  kind,
  class: 'interactive',
  stream: NO_STREAM,
  chunks: [2, 2],
  ...more,
});

test(
  'an interactive job behind background work starts within one chunk',
  { tags: ['hot:view'] },
  async () => {
    const urgent: Promise<unknown>[] = [];
    const pool = poolOf(1, (name) => {
      if (name === '1:0.3') urgent.push(pool.scheduler.submit(job(2)).outcome);
    });
    const background = pool.scheduler.submit(job(1, { class: 'background', chunks: [8] }));
    expect(await background.outcome).toEqual({ state: 'done', status: 0 });
    await Promise.all(urgent);
    expect(pool.ran.slice(3, 9)).toEqual(['1:0.3', '2:0.0', '2:0.1', '2:1.0', '2:1.1', '1:0.4']);
    expect(pool.released).toEqual([2, 1]);
  },
);

test(
  'a newer request on a stream stops the old one, whose outcome is cancelled even if it was done',
  { tags: ['hot:view'] },
  async () => {
    const pool = poolOf(1, (name) => {
      if (name === '1:0.1') second = pool.scheduler.submit(job(2, { stream: 5 }));
      if (name === '2:1.1') third = pool.scheduler.submit(job(3, { stream: 5 }));
    });
    let second = pool.scheduler.submit(job(9));
    let third = second;
    const first = pool.scheduler.submit(job(1, { stream: 5 }));
    expect(await first.outcome).toEqual({ state: 'cancelled', status: 0 });
    expect(await second.outcome).toEqual({ state: 'cancelled', status: 0 });
    expect(await third.outcome).toEqual({ state: 'done', status: 0 });
    // The first gave up between two chunks, and everything that began was cleaned up.
    expect(pool.ran.filter((name) => name.startsWith('1'))).toEqual(['1:0.0', '1:0.1']);
    expect(pool.released).toEqual([1, 2, 3]);
  },
);

test(
  'a pool set to one worker uses no other from the next chunk on, and a job that throws harms no other',
  { tags: ['hot:view'] },
  async () => {
    const pool = poolOf(3);
    pool.handlers.set(3, {
      run: () => {
        throw new Error('broken');
      },
    });
    // 70 jobs for 64 slots: the last ones wait for a slot.
    const all = Array.from({ length: 70 }, (_, i) => pool.scheduler.submit(job(i === 4 ? 3 : 1)));
    const outcomes = await Promise.all(all.map((handle) => handle.outcome));
    expect(outcomes.filter((outcome) => outcome.state === 'done')).toHaveLength(69);
    expect(outcomes[4]).toEqual({ state: 'failed', status: STATUS_THREW });

    pool.scheduler.setConcurrency(1);
    expect([0, 1, 2].map((worker) => pool.board.mayWork(worker))).toEqual([true, false, false]);
    const last = pool.scheduler.submit(job(1, { chunks: [100] }));
    const wait = pool.scheduler.close();
    expect((await last.outcome).state).toBe('cancelled');
    await wait;
    await Promise.all(pool.loops);
  },
);
