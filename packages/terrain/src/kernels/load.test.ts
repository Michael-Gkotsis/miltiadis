import { HEADER, PARTS, SIZES } from '@miltiadis/domain/layout';
import { expect, test } from 'vitest';
import { createSmallestMemory } from '../memory/create-memory.ts';
import { u32At } from '../memory/views.ts';
import { builtKernels } from '../testing/index.ts';
import { instantiateKernels } from './load.ts';

test(
  'an attach is refused, with the field named, when the header was written for another layout or ABI, and the ninth attach finds no slot',
  { tags: ['format'] },
  async () => {
    // Expected: M0 plan 4.4 steps 2 and 3. A refused thread must not run kernels on a memory laid out
    // for another module (PERF-MEM-01; WASM-11).
    const module = await builtKernels();
    for (const field of ['magic', 'layoutVersion', 'layoutHash', 'abiVersion'] as const) {
      const memory = createSmallestMemory();
      const word = u32At(memory, PARTS.header.offset + HEADER[field], 1);
      word[0] = (word[0] ?? 0) + 1;
      expect.soft(instantiateKernels(module, memory), field).toEqual({
        ok: false,
        error: { code: 'kernel.attach.layout-mismatch', field },
      });
    }

    const memory = createSmallestMemory();
    const indices: number[] = [];
    for (let i = 0; i < SIZES.workerCapacity; i += 1) {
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
