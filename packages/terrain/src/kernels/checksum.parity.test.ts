import { FIXED_BYTES } from '@miltiadis/domain/layout';
import { seededInts } from '@miltiadis/domain/testing';
import { expect, test } from 'vitest';
import { createSmallestMemory } from '../memory/create-memory.ts';
import { scratchOffset, u16At } from '../memory/views.ts';
import { builtKernels } from '../testing/index.ts';
import { instantiateKernels } from './load.ts';
import { checksumU16Ts, fillTestWords } from './self-test.ts';

test(
  'checksumU16Ts and tk_checksum_u16 give the same checksum on seeded inputs and the known answers of plan 10.3',
  { tags: ['hot:detmath'] },
  async () => {
    // Property layer (test-strategy Rule 4: 2 s per test; about 300 ms). Parity (WASM-24): the TypeScript reference is what a thread uses when its self-test fails, so
    // it must give the kernel's bits. Known answers: the plan 10.3 table, computed there by an
    // independent script and checked by `cargo test` (crates/kernels-check/tests/checksum.rs).
    const memory = createSmallestMemory();
    const k = instantiateKernels(await builtKernels(), memory);
    if (!k.ok) throw new Error(`attach refused: ${k.error.code}`);
    const { ctx, exports } = k.value;
    const scratch = scratchOffset(k.value.workerIndex);
    const all = fillTestWords(u16At(memory, FIXED_BYTES, 1_048_576)); // in the tile pool
    expect.soft(checksumU16Ts(all.subarray(0, 4096)).toString(16)).toBe('f5095794');
    expect.soft(checksumU16Ts(all).toString(16)).toBe('bac08f51');
    expect
      .soft((exports.tk_checksum_u16(ctx, FIXED_BYTES, all.length) >>> 0).toString(16))
      .toBe('bac08f51');
    expect.soft(checksumU16Ts(new Uint16Array(0)).toString(16)).toBe('811c9dc5');
    expect.soft(checksumU16Ts(Uint16Array.of(1)).toString(16)).toBe('a877e869');
    expect.soft(checksumU16Ts(Uint16Array.of(0, 1, 2, 3)).toString(16)).toBe('86877214');

    // 100 seeded inputs of 0 to 32,767 words in the scratch arena (test-strategy C8).
    const ints = seededInts(0x5eed0002);
    const words = u16At(memory, scratch, 32_768);
    for (let run = 0; run < 100; run += 1) {
      const n = ints.below(32_768);
      for (let i = 0; i < n; i += 1) words[i] = ints.below(65_536);
      const wasm = exports.tk_checksum_u16(ctx, scratch, n) >>> 0;
      expect
        .soft(wasm, `run ${String(run)}, ${String(n)} words`)
        .toBe(checksumU16Ts(words.subarray(0, n)));
    }
  },
);
