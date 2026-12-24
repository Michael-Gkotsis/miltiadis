import { checkHasherContract } from '@miltiadis/domain/testing';
import { createSmallestMemory, instantiateKernels } from '@miltiadis/terrain/kernels';
import { builtKernels } from '@miltiadis/terrain/testing';
import { expect, inject, test } from 'vitest';
import { createWasmHasherFactory } from './sha256-wasm.ts';

declare module 'vitest' {
  /** Values that `vitest.config.ts` hands to every test (`test.provide`). */
  export interface ProvidedContext {
    /** The text of `crates/kernels-check/vectors/sha256.json` (M0 plan 3.9). */
    katSha256Text: string;
  }
}

test(
  'the Wasm SHA-256 meets the Hasher contract: every known answer of the shared vector file, the golden included, the split law, and finished until reset',
  { tags: ['hot:detmath'] },
  async () => {
    // Contract layer (test-strategy Rule 4: 1 s per test; about 110 ms, most of it the attach and
    // the 1 MiB row). The `Hasher` port suite (M0 plan 10.1) against `sha256-wasm`, the kernel that ships. Expected
    // values: the shared vector file, whose rows are the FIPS 180-4 vectors and the M0 plan 10.3
    // table; the same file is read by `cargo test` and by the `sha256-ts` and `sha256-node` suites.
    const k = instantiateKernels(await builtKernels(), createSmallestMemory());
    if (!k.ok) throw new Error(`attach refused: ${k.error.code}`);
    expect(checkHasherContract(createWasmHasherFactory(k.value), inject('katSha256Text'))).toEqual(
      [],
    );
  },
);
