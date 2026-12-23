import { expect, test } from 'vitest';
import { serve, type Step, type WorkerScope } from '../../../workers/serve.ts';
import { createWorkerClient } from './client.ts';

/** Joins a client to `serve` in this thread: what one end posts, the other end's listener gets. */
function pair(handle: (request: unknown, step: Step) => Promise<string>) {
  const inWorker = new Map<string, (event: never) => void>();
  const inWindow = new Map<string, (event: { data: unknown }) => void>();
  let terminated = 0;
  const scope = {
    postMessage: (data: unknown) => inWindow.get('message')?.({ data }),
    addEventListener: (type: string, listener: (event: never) => void) =>
      inWorker.set(type, listener),
  } satisfies WorkerScope;
  serve(scope, handle);
  const faults: unknown[] = [];
  const client = createWorkerClient<string, string>('unused', {
    onFault: (source, facts) => faults.push({ source, facts }),
    start: () => ({
      postMessage: (data: unknown) => inWorker.get('message')?.({ data } as never),
      addEventListener: (type: string, listener: unknown) =>
        void inWindow.set(type, listener as never),
      terminate: () => {
        terminated += 1;
      },
    }),
  });
  /** What a browser does with a rejection that nothing in the worker handles. */
  const reject = (reason: unknown): void => {
    inWorker.get('unhandledrejection')?.({ reason, preventDefault: () => undefined } as never);
  };
  return { client, faults, reject, terminated: () => terminated };
}

test(
  'overlapping requests to a worker get their own replies, and a step holds the worker until the window has handled it',
  { tags: ['exit:M00-X07'] },
  async () => {
    const order: string[] = [];
    const { client } = pair(async (request, step) => {
      if (request === 'slow') {
        await step('before');
        order.push('worker goes on');
      }
      return `reply to ${String(request)}`;
    });
    const onStep = async (label: string): Promise<void> => {
      await Promise.resolve();
      order.push(`window handled ${label}`);
    };
    const slow = client.request('slow', { onStep });
    expect(await client.request('fast')).toBe('reply to fast');
    expect(await slow).toBe('reply to slow');
    // The marker of a probe attempt is written at a step: it must stand before the attempt runs.
    expect(order).toEqual(['window handled before', 'worker goes on']);
  },
);

test(
  'a fault or an abort ends the worker and rejects what is open, and a fault is reported without its message',
  { tags: ['exit:M00-X07'] },
  async () => {
    const never = () => new Promise<string>(() => undefined);
    const broken = pair(never);
    const open = broken.client.request('a');
    broken.reject(new RangeError('/home/pat/plan.db'));
    await expect(open).rejects.toMatchObject({ code: 'worker.fault' });
    await expect(broken.client.request('b')).rejects.toMatchObject({ code: 'worker.fault' });
    expect(broken.faults).toMatchObject([
      { source: 'worker-rejection', facts: { name: 'RangeError' } },
    ]);
    expect(JSON.stringify(broken.faults)).not.toContain('pat');

    const cancelled = pair(never);
    const controller = new AbortController();
    const long = cancelled.client.request('a', { signal: controller.signal });
    controller.abort();
    await expect(long).rejects.toMatchObject({ name: 'AbortError' });
    expect([broken.terminated(), cancelled.terminated(), cancelled.faults.length]).toEqual([
      1, 1, 0,
    ]);
  },
);
