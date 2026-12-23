import { expect, test } from 'vitest';
import { builtKernels } from '../testing/index.ts';
import { LAYOUT } from './abi.generated.ts';
import { instantiateKernels } from './load.ts';
import { createSpikeMemory } from './memory-plan.ts';

// `slow` (test-strategy Rule 4): about 150 ms against the 50 ms cap of a unit test: five fresh 8 MiB
// memories, each with its 2 MiB test region written.
test(
  'an attach is refused, with the field named, when the header was written for another layout or ABI, and the ninth attach finds no slot',
  { tags: ['format', 'slow'] },
  async () => {
    // Expected: plan 4.4 steps 2 and 3 and the cases of plan 10.1 (`load.test.ts`). A refused
    // thread must not run kernels on a memory laid out for another module (PERF-MEM-01; WASM-11).
    const module = await builtKernels();
    const fields = [
      ['magic', LAYOUT.header.magic],
      ['layoutVersion', LAYOUT.header.layoutVersion],
      ['layoutHash', LAYOUT.header.layoutHash],
      ['abiVersion', LAYOUT.header.abiVersion],
    ] as const;
    for (const [field, at] of fields) {
      const memory = createSpikeMemory();
      const header = new Uint32Array(memory.buffer, LAYOUT.headerOffset, 16);
      header[at / 4] = (header[at / 4] ?? 0) + 1;
      expect.soft(instantiateKernels(module, memory), field).toEqual({
        ok: false,
        error: { code: 'kernel.attach.layout-mismatch', field },
      });
    }

    const memory = createSpikeMemory();
    const indices: number[] = [];
    for (let i = 0; i < LAYOUT.workerCapacity; i += 1) {
      const k = instantiateKernels(module, memory);
      if (k.ok) indices.push(k.value.workerIndex);
    }
    expect(indices).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(instantiateKernels(module, memory)).toEqual({
      ok: false,
      error: { code: 'kernel.attach.no-slot' },
    });
  },
);
