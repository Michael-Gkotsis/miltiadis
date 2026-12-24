import { FIXED_BYTES, HEADER } from '@miltiadis/domain/layout';
import { expect, test } from 'vitest';
import { instantiateKernels } from '../kernels/load.ts';
import { builtKernels } from '../testing/index.ts';
import {
  createTerrainMemory,
  MEMORY_CLASSES,
  memoryClassFor,
  type MemoryClass,
} from './create-memory.ts';
import { headerWord } from './views.ts';

const GB = 1_000_000_000;
const MIB = 1_048_576;

test(
  'each memory class has its planned size and takes a worker, and a machine gets the class that fits it',
  { tags: ['format'] },
  async () => {
    // Sizes and limits: M2 plan 5.2.
    const module = await builtKernels();
    const planned: [MemoryClass, number][] = [
      ['small', 736],
      ['target', 1472],
      ['large', 2496],
    ];
    for (const [name, mib] of planned) {
      const memory = createTerrainMemory(MEMORY_CLASSES[name]);
      if (!memory.ok) throw new Error(`${name}: ${memory.error.code}`);
      expect(memory.value.buffer.byteLength, name).toBe(mib * MIB);
      expect(instantiateKernels(module, memory.value).ok, name).toBe(true);
      const heapEnd =
        headerWord(memory.value, HEADER.workHeapOffset) +
        headerWord(memory.value, HEADER.workHeapPages) * 65_536;
      expect(heapEnd, name).toBe(mib * MIB);
      expect(headerWord(memory.value, HEADER.tilePoolOffset)).toBe(FIXED_BYTES);
    }

    const choice = (
      totalBytes: number,
      maxSharedPages: number | null = null,
      isReservationCharged = false,
    ): MemoryClass => memoryClassFor({ totalBytes, maxSharedPages, isReservationCharged });
    expect([4, 8, 15].map((gb) => choice(gb * GB))).toEqual(['small', 'target', 'large']);
    // 2,496 MiB are 39,936 pages.
    expect([39_936, 39_935, 1].map((pages) => choice(15 * GB, pages))).toEqual([
      'large',
      'target',
      'small',
    ]);
    expect([4, 8, 15].map((gb) => choice(gb * GB, null, true))).toEqual([
      'small',
      'small',
      'target',
    ]);
  },
);
