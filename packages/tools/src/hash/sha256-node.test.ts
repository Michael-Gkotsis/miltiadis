import { checkHasherContract } from '@miltiadis/domain/testing';
import { expect, inject, test } from 'vitest';
import { sha256NodeFactory } from './sha256-node.ts';

declare module 'vitest' {
  /** Values that `vitest.config.ts` hands to every test (`test.provide`). */
  export interface ProvidedContext {
    /** The text of `crates/kernels-check/vectors/sha256.json` (M0 plan 3.9). */
    katSha256Text: string;
  }
}

test(
  'the Node crypto SHA-256 meets the Hasher contract: every known answer of the shared vector file, the golden included, the split law, and finished until reset',
  { tags: ['hot:detmath'] },
  () => {
    // Contract layer (test-strategy Rule 4: 1 s per test). The `Hasher` port suite (M0 plan 10.1)
    // against `sha256-node`, the third implementation of plan 4.1; the same vector file and the same
    // check run against `sha256-ts` (domain) and `sha256-wasm` (sim), so all three give one answer.
    expect(checkHasherContract(sha256NodeFactory, inject('katSha256Text'))).toEqual([]);
  },
);
