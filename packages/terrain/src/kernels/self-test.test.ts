import { expect, test } from 'vitest';
import { builtKernels } from '../testing/index.ts';
import { LAYOUT } from './abi.generated.ts';
import { instantiateKernels, type KernelInstance } from './load.ts';
import { SHA_PATTERN, TEST_WORDS, canaryOffset, createSpikeMemory } from './memory-plan.ts';
import { runSelfTest } from './self-test.ts';

// `slow` (test-strategy Rule 4): about 100 ms against the 50 ms cap of a unit test; four fresh 8 MiB
// memories, and each self-test hashes the 64 KiB pattern and probes 192 KiB of stack.
test(
  'a fresh attach passes the self-test, and a corrupted test word, pattern byte or canary byte fails the step that reads it',
  { tags: ['determinism', 'slow'] },
  async () => {
    // Expected: plan 4.4 step 5 (known answers from plan 10.3) and the counters of plan 7.3: 4,096
    // checksum words, 1,025 SHA-256 blocks, 24 x 2,048 stack-probe reads. A thread whose kernel
    // gives a wrong answer must fall back to TypeScript instead of recording wrong bytes.
    const module = await builtKernels();
    const attach = (corrupt?: (bytes: Uint8Array, k: KernelInstance) => void): KernelInstance => {
      const memory = createSpikeMemory();
      const k = instantiateKernels(module, memory);
      if (!k.ok) throw new Error(`attach refused: ${k.error.code}`);
      corrupt?.(new Uint8Array(memory.buffer), k.value);
      return k.value;
    };

    const fresh = attach();
    let clock = 10;
    expect(runSelfTest(fresh, () => (clock += 3))).toEqual({ ok: true, failedStep: null, ms: 3 });
    const c = LAYOUT.counters;
    expect
      .soft([
        fresh.counters[c.checksumWords],
        fresh.counters[c.sha256Blocks],
        fresh.counters[c.stackProbeReads],
      ])
      .toEqual([4096, 1025, 24 * 2048]);

    const flip = (at: number) => (bytes: Uint8Array) => {
      bytes[at] = (bytes[at] ?? 0) ^ 1;
    };
    expect
      .soft(runSelfTest(attach(flip(TEST_WORDS.offset + 2 * 4095))).failedStep)
      .toBe('checksum');
    expect.soft(runSelfTest(attach(flip(SHA_PATTERN.offset + 65_535))).failedStep).toBe('sha256');
    expect
      .soft(
        runSelfTest(
          attach((bytes, k) => {
            flip(canaryOffset(k.workerIndex) + 7)(bytes);
          }),
        ).failedStep,
      )
      .toBe('canary');
  },
);
