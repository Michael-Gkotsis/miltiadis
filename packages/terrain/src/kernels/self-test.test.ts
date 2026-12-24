import { COUNTERS } from '@miltiadis/domain/layout';
import { expect, test } from 'vitest';
import { createSmallestMemory } from '../memory/create-memory.ts';
import { canaryOffset, u8At } from '../memory/views.ts';
import { builtKernels } from '../testing/index.ts';
import { instantiateKernels, type KernelInstance } from './load.ts';
import { runSelfTest } from './self-test.ts';

// `slow` (test-strategy Rule 4): each self-test hashes the 64 KiB pattern and probes 192 KiB of stack.
test(
  'a fresh attach passes the self-test, and a kernel that gives a wrong answer or a changed canary fails its step',
  { tags: ['determinism', 'slow'] },
  async () => {
    // Expected: M0 plan 4.4 step 5 (known answers from plan 10.3) and the counters of plan 7.3: 4,096
    // checksum words, 1,025 SHA-256 blocks, 24 x 2,048 stack-probe reads. A thread whose kernel
    // gives a wrong answer must fall back to TypeScript instead of recording wrong bytes.
    const module = await builtKernels();
    const attach = (): KernelInstance => {
      const k = instantiateKernels(module, createSmallestMemory());
      if (!k.ok) throw new Error(`attach refused: ${k.error.code}`);
      return k.value;
    };

    const fresh = attach();
    let clock = 10;
    expect(runSelfTest(fresh, () => (clock += 3))).toEqual({ ok: true, failedStep: null, ms: 3 });
    expect
      .soft([
        fresh.counters[COUNTERS.checksumWords],
        fresh.counters[COUNTERS.sha256Blocks],
        fresh.counters[COUNTERS.stackProbeReads],
      ])
      .toEqual([4096, 1025, 24 * 2048]);

    /** The step that fails when the kernel `name` returns one more than it should. */
    const failsWith = (
      name: 'tk_checksum_u16' | 'sk_sha256_compress' | 'tk_stack_probe',
    ): string | null => {
      const k = attach();
      const kernels: Readonly<Record<typeof name, (...args: number[]) => number>> = k.exports;
      const wrong = (...args: number[]): number => kernels[name](...args) + 1;
      const exports = { ...k.exports, [name]: wrong };
      return runSelfTest({ ...k, exports }).failedStep;
    };
    expect.soft(failsWith('tk_checksum_u16')).toBe('checksum');
    expect.soft(failsWith('sk_sha256_compress')).toBe('sha256');
    expect.soft(failsWith('tk_stack_probe')).toBe('stack');
    const k = attach();
    u8At(k.memory, canaryOffset(k.workerIndex) + 7, 1).fill(0);
    expect(runSelfTest(k).failedStep).toBe('canary');
  },
);
