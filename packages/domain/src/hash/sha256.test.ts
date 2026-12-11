import { expect, inject, test } from 'vitest';
import { checkHasherContract } from '../testing/hasher-contract.ts';
import { sha256TsFactory } from './sha256.ts';

declare module 'vitest' {
  /** Values that `vitest.config.ts` hands to every test (`test.provide`). */
  export interface ProvidedContext {
    /** The text of `crates/kernels-check/vectors/sha256.json`, the one known-answer file (M0 plan 3.9). */
    katSha256Text: string;
  }
}

// Contract layer (test-strategy Rule 4: 1 s per test). About 60 ms: the standard one-million-byte
// FIPS row is about 1 MiB of hashing at the reference speed of about 90 MB/s.
test(
  'the TypeScript SHA-256 meets the Hasher contract: every known answer of the shared vector file, the golden included, the split law, and finished until reset',
  { tags: ['hot:detmath'] },
  () => {
    // The `Hasher` port suite (M0 plan 10.1), run here against `sha256-ts` with the throwing-Math
    // guard installed; `sim` runs it against `sha256-wasm` and `tools` against `sha256-node`.
    // Expected values: the published FIPS 180-4 vectors, and for the pattern and golden rows the M0
    // plan 10.3 table (an independent script, checked again with Python hashlib and Node crypto).
    // The same file is read by `cargo test` in crates/kernels-check, so the answers are shared.
    expect(checkHasherContract(sha256TsFactory, inject('katSha256Text'))).toEqual([]);
  },
);
