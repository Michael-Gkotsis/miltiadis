/**
 * Spike S-07 (M0 plan 10.4; R4 WASM-05; risk R-14) on the module that `pnpm kernels:build` built with
 * stable Rust: it imports exactly one shared memory, attaches to a memory whose maximum is at or below
 * the declared one, and is refused by a larger or a non-shared memory. `pnpm check` builds the module
 * before Vitest runs; run `pnpm kernels:build` first when running this file alone.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import { readAbi } from './abi.ts';
import { checkModule } from './check-module.ts';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const MODULE_PATH = fileURLToPath(
  new URL('../../../terrain/dist/kernels/kernels.wasm', import.meta.url),
);

/** Block 0 of the spike layout (plan 3.8): its context block, and a word buffer in its scratch arena. */
const CTX = 0x150000;
const SCRATCH = 0x160000;

const memoryOf = (pages: number, shared: boolean): WebAssembly.Memory =>
  new WebAssembly.Memory({ initial: pages, maximum: pages, shared });

test(
  'the built module imports exactly one shared memory and runs on any shared memory up to its declared maximum, and on no other',
  { tags: ['hot:detmath'] },
  () => {
    // Expected: S-07's pass criteria. The declared maximum is 128 pages (--max-memory=8388608); import
    // matching accepts a memory whose maximum is at or below it, which lets M2 declare a large
    // maximum and pass the arena the hardware profile allows (R-14). The checksum of [0, 1, 2, 3] is
    // 0x86877214 (plan 10.3), and counter slot 2 (checksum words) then holds 4.
    const bytes = new Uint8Array(readFileSync(MODULE_PATH));
    const abi = readAbi(root);
    expect(checkModule(bytes, abi)).toEqual([]);
    const module = new WebAssembly.Module(bytes);
    expect(WebAssembly.Module.imports(module)).toEqual([
      { module: 'env', name: 'memory', kind: 'memory' },
    ]);
    expect(abi.memory.maximumPages).toBe(128);

    const attach = (memory: WebAssembly.Memory): Record<string, unknown> =>
      new WebAssembly.Instance(module, { env: { memory } }).exports;
    expect(() => attach(memoryOf(128, true))).not.toThrow();
    expect(() => attach(memoryOf(129, true))).toThrow();
    expect(() => attach(memoryOf(128, false))).toThrow();

    const smaller = memoryOf(64, true);
    const exports = attach(smaller) as unknown as {
      tk_checksum_u16(ctx: number, data: number, nWords: number): number;
    };
    new Uint16Array(smaller.buffer, SCRATCH, 4).set([0, 1, 2, 3]);
    expect(exports.tk_checksum_u16(CTX, SCRATCH, 4) >>> 0).toBe(0x86877214);
    const ctx = new Uint32Array(smaller.buffer, CTX, 8);
    expect({ lastError: ctx[2], checksumWords: ctx[6] }).toEqual({
      lastError: 0,
      checksumWords: 4,
    });
  },
);
