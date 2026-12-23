import { expect, test } from 'vitest';
import { measureBuffers, type Allocator } from './buffers.ts';

const MIB = 1024 * 1024;
const GIB = 1024 * MIB;

/** A machine that refuses a single buffer above `single`, and Wasm memories above `wasmPages`. */
const machine = (single: number, wasmPages: number): Allocator => ({
  shared: (bytes) => {
    if (bytes > single) throw new RangeError('refused');
    return {};
  },
  wasm: (pages) => {
    if (pages > wasmPages) throw new RangeError('refused');
    return {};
  },
});

test(
  'the buffer search finds a ceiling to 64 MiB, never asks above the cap, and announces each attempt first',
  { tags: ['exit:M00-X07'] },
  async () => {
    // Expected: M0 plan 4.9. 1,500 MiB lies between two steps of 64 MiB, 1,472 and 1,536.
    const steps: string[] = [];
    const step = (label: string): Promise<void> => {
      steps.push(label);
      return Promise.resolve();
    };
    expect(await measureBuffers(4 * GIB, step, machine(1500 * MIB, 20_000))).toEqual({
      maxSingleSharedBytes: 1472 * MIB,
      maxTotalSharedBytes: 4 * GIB,
      maxWasmSharedPages: 16_384,
      atLimit: 'exception',
    });
    expect(steps.slice(0, 4)).toEqual(['single.256', 'single.512', 'single.1024', 'single.2048']);

    // A cap between two doublings is tried itself, rounded down; nothing above it is asked for.
    const asked: number[] = [];
    const roomy: Allocator = { shared: (bytes) => asked.push(bytes), wasm: () => ({}) };
    expect(await measureBuffers(700 * MIB, step, roomy)).toEqual({
      maxSingleSharedBytes: 640 * MIB,
      maxTotalSharedBytes: 512 * MIB,
      maxWasmSharedPages: 8192,
      atLimit: 'not-reached',
    });
    expect(Math.max(...asked)).toBe(640 * MIB);
  },
);
