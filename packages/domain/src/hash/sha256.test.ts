import { expect, inject, test } from 'vitest';
import { fromHex, toHex } from '../bytes/hex.ts';
import { InvariantError } from '../core/errors.ts';
import { seededInts } from '../testing/seeded-ints.ts';
import { createSha256, sha256 } from './sha256.ts';

declare module 'vitest' {
  /** Values that `vitest.config.ts` hands to every test (`test.provide`). */
  export interface ProvidedContext {
    /** The text of `crates/kernels-check/vectors/sha256.json`, the one known-answer file (M0 plan 3.9). */
    katSha256Text: string;
  }
}

/** One row of the vector file, as written (M0 plan 3.9). */
interface VectorCase {
  readonly name?: unknown;
  readonly inputHex?: unknown;
  readonly generator?: { readonly pattern?: unknown; readonly bytes?: unknown };
  readonly sha256Hex?: unknown;
}

/**
 * The input of one row: `inputHex`, or a `generator` `{ "pattern": "i*A+B", "bytes": n }` whose byte
 * `i` is `(i * A + B) mod 256`. The same reading as `crates/kernels-check/tests/sha256.rs`.
 */
function inputOf(row: VectorCase): Uint8Array | string {
  if (typeof row.inputHex === 'string' && row.generator === undefined) {
    const bytes = fromHex(row.inputHex);
    return bytes.ok ? bytes.value : `bad inputHex (${bytes.error.code})`;
  }
  const { pattern, bytes } = row.generator ?? {};
  if (row.inputHex !== undefined || typeof pattern !== 'string' || typeof bytes !== 'number') {
    return 'needs exactly one of inputHex and generator { pattern, bytes }';
  }
  const match = /^i\*(\d+)\+(\d+)$/.exec(pattern);
  if (match === null || !Number.isSafeInteger(bytes) || bytes < 0) {
    return `generator ${JSON.stringify(row.generator)} is not of the form i*A+B over n bytes`;
  }
  const a = Number(match[1]) % 256;
  const b = Number(match[2]) % 256;
  const out = new Uint8Array(bytes);
  for (let i = 0; i < bytes; i += 1) out[i] = ((i % 256) * a + b) % 256;
  return out;
}

// `slow` (test-strategy Rule 4): 40 to 60 ms against the 50 ms cap of a unit test, because the
// standard one-million-byte FIPS row is about 1 MiB of hashing at the reference speed of about 90 MB/s.
test(
  'the TypeScript SHA-256 gives every known answer of the shared vector file',
  { tags: ['hot:detmath', 'slow'] },
  () => {
    // Expected values: the published FIPS 180-4 vectors, and for the pattern and golden rows the
    // M0 plan 10.3 table (an independent script, checked again with Python hashlib and Node crypto).
    // The same file is read by `cargo test` in crates/kernels-check, so the answers are shared.
    const doc = JSON.parse(inject('katSha256Text')) as {
      kind?: unknown;
      schemaVersion?: unknown;
      cases?: unknown;
    };
    expect(doc.kind).toBe('kat-sha256');
    expect(doc.schemaVersion).toBe(1);
    expect(Array.isArray(doc.cases) && doc.cases.length > 0).toBe(true);
    for (const row of doc.cases as readonly VectorCase[]) {
      const name = typeof row.name === 'string' ? row.name : '<unnamed>';
      const input = inputOf(row);
      expect.soft(typeof input, `${name}: ${String(input)}`).toBe('object');
      if (typeof input === 'string') continue;
      expect.soft(toHex(sha256(input)), name).toBe(row.sha256Hex);
    }
  },
);

test(
  'the streaming hasher gives the one-shot digest for every split of the input, and hashes again only after reset()',
  { tags: ['hot:detmath'] },
  () => {
    // Law: the digest does not depend on how the message is fed to `update` (the tail buffer and
    // the length field are written once, here, for every compression function; M0 plan 4.1). Inputs
    // of 0 to 8,191 bytes split at up to eight points, 100 cases with a fixed seed (test-strategy C8).
    const ints = seededInts(0x5eed0001);
    const hasher = createSha256();
    for (let run = 0; run < 100; run += 1) {
      const input = new Uint8Array(ints.below(8192));
      for (let i = 0; i < input.length; i += 1) input[i] = ints.below(256);
      const cuts = Array.from({ length: ints.below(9) }, () => ints.below(input.length + 1));
      cuts.sort((x, y) => x - y);
      hasher.reset();
      let from = 0;
      for (const cut of [...cuts, input.length]) {
        hasher.update(input.subarray(from, cut));
        from = cut;
      }
      expect
        .soft(toHex(hasher.digest()), `run ${String(run)}, cuts ${cuts.join(',')}`)
        .toBe(toHex(sha256(input)));
    }

    // A finished hasher refuses more input and a second digest instead of hashing on from a
    // padded state, which would give a wrong digest silently.
    const finished = createSha256().update(new Uint8Array([0x61, 0x62, 0x63]));
    const abc = toHex(finished.digest());
    expect.soft(() => finished.update(new Uint8Array(1))).toThrow(InvariantError);
    expect.soft(() => finished.digest()).toThrow(InvariantError);
    finished.reset();
    expect.soft(toHex(finished.update(new Uint8Array([0x61, 0x62, 0x63])).digest())).toBe(abc);
  },
);
