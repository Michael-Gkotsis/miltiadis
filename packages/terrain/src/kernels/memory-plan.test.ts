import { expect, test } from 'vitest';
import {
  SHA_PATTERN,
  SPIKE_LAYOUT as L,
  SPIKE_MEMORY_BYTES,
  TEST_WORDS,
  blockOffset,
  canaryOffset,
  createSpikeMemory,
  ctxOffset,
  scratchOffset,
  stackTop,
} from './memory-plan.ts';

// `slow` (test-strategy Rule 4): about 60 ms in a whole run against the 50 ms cap of a unit test; it
// makes the 8 MiB memory and writes its 2 MiB test region.
test(
  'the memory plan generated from abi.json is the layout of plan 3.8, and createSpikeMemory writes its header and test region',
  { tags: ['format', 'slow'] },
  () => {
    // Expected values: the M0 plan 3.8 tables and arithmetic, and the first words of the test region
    // from plan 10.3 (computed there by an independent script).
    expect.soft(blockOffset(L.workerCapacity)).toBe(0x410000);
    expect.soft(L.testRegionOffset + L.testRegionBytes).toBe(SPIKE_MEMORY_BYTES);
    expect.soft(SPIKE_MEMORY_BYTES).toBe(0x800000);
    expect.soft(stackTop(0)).toBe(0x150000);
    expect.soft(ctxOffset(7)).toBe(0x3f0000);
    expect.soft(scratchOffset(7) + L.block.scratchBytes).toBe(0x410000);
    expect.soft(SHA_PATTERN.offset).toBe(0x610000);

    // No two regions share a byte, and together they stay inside the memory.
    const regions: [string, number, number][] = [
      ['linker', 0, L.linkerEnd],
      ['header', L.headerOffset, L.headerBytes],
      ['test words', TEST_WORDS.offset, 2 * TEST_WORDS.count],
      ['sha pattern', SHA_PATTERN.offset, SHA_PATTERN.bytes],
    ];
    for (let i = 0; i < L.workerCapacity; i += 1) {
      regions.push([`stack ${String(i)}`, canaryOffset(i), L.block.stackBytes]);
      regions.push([`ctx ${String(i)}`, ctxOffset(i), L.block.ctxBytes]);
      regions.push([`scratch ${String(i)}`, scratchOffset(i), L.block.scratchBytes]);
    }
    regions.sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1));
    let end = 0;
    for (const [name, start, bytes] of regions) {
      expect
        .soft(start, `${name} starts at or after the previous region's end`)
        .toBeGreaterThanOrEqual(end);
      end = start + bytes;
    }
    expect.soft(end).toBeLessThanOrEqual(SPIKE_MEMORY_BYTES);

    const memory = createSpikeMemory();
    expect(memory.buffer.byteLength).toBe(SPIKE_MEMORY_BYTES);
    const bytes = new Uint8Array(memory.buffer);
    expect
      .soft(String.fromCharCode(...bytes.subarray(L.headerOffset, L.headerOffset + 4)))
      .toBe('TKM0');
    expect
      .soft([...new Uint16Array(memory.buffer, TEST_WORDS.offset, 4)])
      .toEqual([0x3039, 0xce70, 0x6ca7, 0x0ade]);
    expect
      .soft([...bytes.subarray(SHA_PATTERN.offset, SHA_PATTERN.offset + 3)])
      .toEqual([13, 180, 91]);
    expect.soft(bytes[SHA_PATTERN.offset + SHA_PATTERN.bytes]).toBe(0);
  },
);
