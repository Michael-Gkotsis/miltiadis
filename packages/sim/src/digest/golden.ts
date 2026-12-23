/**
 * The golden digest of the build plan, for a runtime that no unit test reaches: an Electron worker and
 * the utility process (M0 plan 10.3; the first row of the digest matrix, STD-TEST-07).
 *
 * @remarks
 * Owns: `goldenHolds`: SHA-256 of the bytes 0 to 255 repeated four times, in TypeScript and in Wasm.
 * Does not own: the known answers that `sha256.json` holds and the unit tests check, or parity
 * (`sha256.parity.test.ts`).
 * Runs in: any thread that attached the kernels. No DOM, no Node imports.
 *
 * DETERMINISM: one byte of difference on any runtime or system blocks the merge.
 *
 * @see docs/plans/M00-foundations.md section 10.3
 */
import { sha256TsFactory, toHex } from '@miltiadis/domain';
import type { KernelInstance } from '@miltiadis/terrain/kernels';
import { createWasmHasherFactory } from './sha256-wasm.ts';

const GOLDEN = '785b0751fc2c53dc14a4ce3d800e69ef9ce1009eb327ccf458afe09c242c26c9';

/** Whether each implementation gives the golden digest on this runtime. */
export interface GoldenResult {
  readonly ts: boolean;
  readonly wasm: boolean;
}

/** Hashes the golden input with both implementations on the calling thread. */
export function goldenHolds(k: KernelInstance): GoldenResult {
  const input = Uint8Array.from({ length: 1024 }, (_, i) => i & 0xff);
  const [ts, wasm] = [sha256TsFactory, createWasmHasherFactory(k)].map(
    (factory) => toHex(factory.create().update(input).digest()) === GOLDEN,
  );
  return { ts: ts === true, wasm: wasm === true };
}
