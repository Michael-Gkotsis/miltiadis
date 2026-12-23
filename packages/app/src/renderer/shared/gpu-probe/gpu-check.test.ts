import { afterEach, expect, test, vi } from 'vitest';
import { askGpuWorker, GPU_PROBE_LIMIT_MS } from './ask-gpu.ts';
import { createGpuCheck } from './gpu-check.ts';

afterEach(() => {
  vi.useRealTimers();
});

test(
  'a GPU probe worker that never answers is ended at the time limit as device-failed, and one start asks only once',
  { tags: ['exit:M00-X07'] },
  async () => {
    vi.useFakeTimers();
    let started = 0;
    let terminated = 0;
    const results: unknown[] = [];
    // A broken driver: the request reaches the worker and nothing ever comes back.
    const silent = () => ({
      postMessage: () => undefined,
      addEventListener: () => undefined,
      terminate: () => void (terminated += 1),
    });
    const check = createGpuCheck({
      onResult: (result) => results.push(result),
      onError: (source) => results.push(source),
      onFault: (source) => results.push(source),
      ask: (onFault) => {
        started += 1;
        return askGpuWorker(onFault, silent);
      },
    });
    const first = check.ensure();
    const second = check.ensure();
    await vi.advanceTimersByTimeAsync(GPU_PROBE_LIMIT_MS - 1);
    expect(check.store.getState().result).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    const failed = { status: 'unavailable', reason: 'device-failed' };
    expect(await first).toMatchObject(failed);
    expect(await second).toBe(await first);
    expect(check.store.getState().result).toBe(await first);
    expect([started, terminated]).toEqual([1, 1]);
    expect(results).toEqual([await first]);
  },
);
