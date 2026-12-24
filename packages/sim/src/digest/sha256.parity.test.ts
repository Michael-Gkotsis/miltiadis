import { compressTs, createSha256, toHex, type CompressFn } from '@miltiadis/domain';
import { COUNTERS } from '@miltiadis/domain/layout';
import { seededInts } from '@miltiadis/domain/testing';
import { createSmallestMemory, instantiateKernels } from '@miltiadis/terrain/kernels';
import { builtKernels } from '@miltiadis/terrain/testing';
import { expect, test } from 'vitest';
import { createWasmHasherFactory } from './sha256-wasm.ts';

test(
  'compressTs and sk_sha256_compress give the same digests and block counts on 1,000 seeded inputs of 0 to 8,191 bytes',
  { tags: ['hot:detmath'] },
  async () => {
    // Property layer (test-strategy Rule 4: 2 s per test; about 300 ms). Parity (WASM-24; M0 plan 10.3): the TypeScript reference and the Rust kernel compress the same
    // blocks to the same state, and the kernel's counter 0 counts exactly the blocks compressTs saw.
    // Each input is fed in one `update`, so its whole blocks cross in one kernel call.
    const k = instantiateKernels(await builtKernels(), createSmallestMemory());
    if (!k.ok) throw new Error(`attach refused: ${k.error.code}`);
    const wasm = createWasmHasherFactory(k.value).create();
    let tsBlocks = 0;
    const counted: CompressFn = (state, data, offset, nBlocks) => {
      tsBlocks += nBlocks;
      compressTs(state, data, offset, nBlocks);
    };
    const ts = createSha256(counted);
    const counter = (): number => k.value.counters[COUNTERS.sha256Blocks] ?? 0;

    const ints = seededInts(0x5eed0003);
    for (let run = 0; run < 1000; run += 1) {
      const input = new Uint8Array(ints.below(8192));
      for (let i = 0; i < input.length; i += 1) input[i] = ints.below(256);
      ts.reset();
      wasm.reset();
      const before = { ts: tsBlocks, wasm: counter() };
      const want = toHex(ts.update(input).digest());
      const got = toHex(wasm.update(input).digest());
      expect.soft(got, `run ${String(run)}, ${String(input.length)} bytes`).toBe(want);
      expect
        .soft((counter() - before.wasm) >>> 0, `run ${String(run)} blocks`)
        .toBe(tsBlocks - before.ts);
    }
  },
);
