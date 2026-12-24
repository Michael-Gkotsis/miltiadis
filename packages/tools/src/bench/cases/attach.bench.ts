/**
 * Attaching the kernels in a worker thread (M0 plan 4.4, 5.1): instantiation, the layout check, the
 * private stack and the self-test, timed inside the thread. The thread is a Node worker thread, not a
 * Web Worker of the window, and its start is not part of the time.
 */
import { createSmallestMemory } from '@miltiadis/terrain/kernels';
import { runKernelThreads } from '../../kernels/kernel-threads.ts';
import type { MeasuredCase } from '../registry.ts';
import { statOf } from '../stats.ts';
import { compileModule } from './kernels.ts';

/** Attaches of one process, each by a new thread on a new memory. */
const ATTACHES = 40;
const ID = 'kernel.attach.worker';

export const attachCase: MeasuredCase = {
  kind: 'measured',
  id: ID,
  budgetIds: [ID],
  runtime: 'node',
  kernelSet: 'wasm',
  processes: 5,
  async measure() {
    const module = await compileModule();
    const job = { selfTest: true, privateStack: true, rounds: 0, depth: 0, seed: 0 };
    const times: number[] = [];
    for (let i = 0; i < ATTACHES; i += 1) {
      const [result] = await runKernelThreads(module, createSmallestMemory(), 1, job);
      if (result === undefined || !('selfTestOk' in result) || result.selfTestOk !== true) {
        throw new Error('bench: a kernel thread did not attach or failed its self-test');
      }
      times.push(result.attachMs);
    }
    const value = statOf(times, 'p95');
    const rest = { samples: times.length, checksum: null, counters: {} };
    return [{ budgetId: ID, value, unit: 'ms', ...rest }];
  },
};
