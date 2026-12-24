import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { compileKernels, createSmallestMemory } from '@miltiadis/terrain/kernels';
import { expect, test } from 'vitest';
import { runKernelThreads } from './kernel-threads.ts';

const MODULE_PATH = fileURLToPath(
  new URL('../../../terrain/dist/kernels/kernels.wasm', import.meta.url),
);

// `slow` (test-strategy Rule 4): about 700 ms against the 50 ms cap of a unit test, almost all of it
// the start-up of nine Node worker threads.
test(
  'eight threads that attach at once to one memory receive the eight distinct blocks and pass the self-test, and a ninth finds no slot',
  { tags: ['determinism', 'slow'] },
  async () => {
    // Expected: plan 10.1 (`load.test.ts` row, the threaded case) and plan 4.4 step 3. Two threads
    // on one block would overwrite each other's stack and scratch arena and record wrong bytes;
    // `Atomics.add` on the header's attach count must hand out each index once.
    const module = await compileKernels(new Uint8Array(readFileSync(MODULE_PATH)));
    const memory = createSmallestMemory();
    const job = { selfTest: true, privateStack: true, rounds: 0, depth: 0, seed: 0 };
    const results = await runKernelThreads(module, memory, 8, job);
    const indices = results.map((r) => ('workerIndex' in r ? r.workerIndex : -1));
    expect(indices.toSorted((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(results.every((r) => 'selfTestOk' in r && r.selfTestOk === true)).toBe(true);
    expect(await runKernelThreads(module, memory, 1, job)).toEqual([
      { attachError: 'kernel.attach.no-slot' },
    ]);
  },
);
