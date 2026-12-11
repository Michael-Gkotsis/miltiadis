/**
 * The `Hasher` port suite and the reader of the shared SHA-256 vector file (M0 plan 3.9, 10.1, 10.3;
 * `test-strategy.md` Rule 3: one contract suite per port, run against every adapter).
 *
 * @remarks
 * Owns: `readSha256Vectors`, the one reader of `crates/kernels-check/vectors/sha256.json` for
 * TypeScript (the Rust reader is `crates/kernels-check/tests/sha256.rs`), and `checkHasherContract`,
 * the contract every `HasherFactory` meets. It returns findings instead of asserting, so the same
 * check runs in a Vitest test on Node and, from M00-T21, in an Electron worker and the utility
 * process, which report their findings back: that is how the golden row reaches every runtime of
 * the digest matrix (exit item M00-X04).
 * Does not own: the adapters (`sha256-ts` in `domain`, `sha256-wasm` in `sim`, `sha256-node` in
 * `tools`); the vector file itself (the caller passes its text).
 * Runs in: every runtime (tests and tools). No DOM, no Node imports.
 *
 * @see docs/plans/M00-foundations.md sections 3.9, 10.1 and 10.3
 * @see ADR-0031 for SHA-256 behind the `Hasher` port
 */
import { fromHex, toHex } from '../bytes/hex.ts';
import { InvariantError } from '../core/errors.ts';
import type { HasherFactory } from '../hash/hasher.ts';
import { sha256 } from '../hash/sha256.ts';
import { seededInts } from './seeded-ints.ts';

/** One row of the vector file, read. */
export interface Sha256Vector {
  /** The row's name; the golden row's name starts with `golden:`. */
  readonly name: string;
  /** The message. */
  readonly input: Uint8Array;
  /** The expected digest, lower-case hex. */
  readonly sha256Hex: string;
}

/** One row as written (M0 plan 3.9). */
interface VectorRow {
  readonly name?: unknown;
  readonly inputHex?: unknown;
  readonly generator?: { readonly pattern?: unknown; readonly bytes?: unknown };
  readonly sha256Hex?: unknown;
}

/**
 * The input of one row: `inputHex`, or a `generator` `{ "pattern": "i*A+B", "bytes": n }` whose
 * byte `i` is `(i * A + B) mod 256`. Returns a problem text for a malformed row.
 */
function inputOf(row: VectorRow): Uint8Array | string {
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

/**
 * Reads the text of `sha256.json` (`kind` `kat-sha256`, `schemaVersion` 1). Returns every
 * well-formed row and one problem line for each thing that is not; a file with problems fails the
 * contract, so a broken row can never pass silently.
 */
export function readSha256Vectors(text: string): {
  readonly cases: readonly Sha256Vector[];
  readonly problems: readonly string[];
} {
  const doc = JSON.parse(text) as { kind?: unknown; schemaVersion?: unknown; cases?: unknown };
  const problems: string[] = [];
  if (doc.kind !== 'kat-sha256') problems.push(`kind is ${String(doc.kind)}, not kat-sha256`);
  if (doc.schemaVersion !== 1)
    problems.push(`schemaVersion is ${String(doc.schemaVersion)}, not 1`);
  const rows = Array.isArray(doc.cases) ? (doc.cases as readonly VectorRow[]) : [];
  if (rows.length === 0) problems.push('the file has no cases');
  const cases: Sha256Vector[] = [];
  for (const row of rows) {
    const name = typeof row.name === 'string' ? row.name : '<unnamed>';
    const input = inputOf(row);
    if (typeof input === 'string') problems.push(`${name}: ${input}`);
    else if (typeof row.sha256Hex !== 'string' || !/^[0-9a-f]{64}$/.test(row.sha256Hex)) {
      problems.push(`${name}: sha256Hex is not 64 lower-case hex digits`);
    } else cases.push({ name, input, sha256Hex: row.sha256Hex });
  }
  if (!cases.some((c) => c.name.startsWith('golden:'))) problems.push('the file has no golden row');
  return { cases, problems };
}

/** Whether `run` throws `InvariantError` `hash.finished`. */
function throwsFinished(run: () => unknown): boolean {
  try {
    run();
    return false;
  } catch (error) {
    return error instanceof InvariantError && error.code === 'hash.finished';
  }
}

/**
 * Checks one `HasherFactory` against the `Hasher` contract (M0 plan 7.1). Returns one line per
 * failure, each starting with the factory's id; an empty list means the adapter meets the contract.
 *
 * The contract: (1) every row of the vector file, the golden row included, gives its digest;
 * (2) the split law: 100 seeded messages of 0 to 8,191 bytes, fed in up to nine pieces cut at
 * seeded points, give the TypeScript reference's one-shot digest (test-strategy C8: 100 runs);
 * (3) the hasher keeps no reference to its input after `update`; (4) a finished hasher throws
 * `InvariantError` `hash.finished` on `update` and `digest`, and hashes again after `reset()`.
 */
export function checkHasherContract(factory: HasherFactory, vectorsText: string): string[] {
  const findings: string[] = [];
  const say = (line: string): void => {
    findings.push(`${factory.id}: ${line}`);
  };
  const { cases, problems } = readSha256Vectors(vectorsText);
  for (const problem of problems) say(`vector file: ${problem}`);
  for (const row of cases) {
    const got = toHex(factory.create().update(row.input).digest());
    if (got !== row.sha256Hex) say(`${row.name}: expected ${row.sha256Hex}, got ${got}`);
  }

  const ints = seededInts(0x5eed0001);
  const hasher = factory.create();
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
    const got = toHex(hasher.digest());
    const want = toHex(sha256(input));
    if (got !== want)
      say(`split law, run ${String(run)}, cuts ${cuts.join(',')}: ${got} != ${want}`);
  }

  const abc = Uint8Array.of(0x61, 0x62, 0x63);
  const abcHex = toHex(sha256(abc));
  const scribbled = abc.slice();
  const copy = factory.create().update(scribbled);
  scribbled.fill(0);
  if (toHex(copy.digest()) !== abcHex) say('the hasher kept a reference to its input');

  const finished = factory.create().update(abc);
  if (toHex(finished.digest()) !== abcHex) say('abc: wrong digest');
  if (!throwsFinished(() => finished.update(new Uint8Array(1)))) {
    say('update after digest did not throw hash.finished');
  }
  if (!throwsFinished(() => finished.digest())) say('a second digest did not throw hash.finished');
  finished.reset();
  if (toHex(finished.update(abc).digest()) !== abcHex) say('reset did not start a new message');
  return findings;
}
