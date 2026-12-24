/**
 * The Rust/Wasm `Hasher` adapter, `sha256-wasm`: the TypeScript streaming hasher of `domain` over
 * the kernel export `sk_sha256_compress` (M0 plan 2.6, 4.1, 7.2).
 *
 * @remarks
 * Owns: the compression function that hands whole blocks to the kernel: it copies up to 1,023
 * blocks at a time into the attached thread's scratch arena (32 bytes of state at the arena's start,
 * data from +64) and makes one call per batch, one boundary crossing per batch (PERF-WASM-02).
 * Does not own: padding, the tail buffer and the length field (`createSha256` in `domain`, written
 * once for every compression function); the attach and the scratch arena (`@miltiadis/terrain/kernels`).
 * Runs in: any thread that attached the kernels: Web Worker, Node worker thread, utility process.
 * No DOM, no Node imports.
 *
 * THREAD: a hasher writes only the scratch arena of the instance it was made from, so it is used
 * on that instance's thread only. Each call copies the state in and out, so several hashers of one
 * instance may be interleaved on that thread.
 *
 * DETERMINISM: the kernel is byte for byte the twin of `compressTs` (parity:
 * `sha256.parity.test.ts`); the state words cross as little-endian `u32`, the order of the host and of
 * WebAssembly (asserted by `createTerrainMemory`, SIM-DET-08).
 *
 * @see docs/plans/M00-foundations.md sections 4.1 and 7.2
 * @see ADR-0031 for SHA-256 behind the `Hasher` port
 */
import { InvariantError, createSha256, min, type HasherFactory } from '@miltiadis/domain';
import {
  scratchOffset,
  STATUS,
  u32At,
  u8At,
  type KernelInstance,
} from '@miltiadis/terrain/kernels';

/** Bytes in one block. */
const BLOCK_BYTES = 64;

/** Most blocks per kernel call: with the state 64 KiB of the scratch arena (M0 plan 4.1). */
const MAX_BLOCKS_PER_CALL = 1023;

/**
 * The `sha256-wasm` factory over the attached instance `k`. Its hashers throw `InvariantError`
 * `hash.wasm.status` (with the status code) if the kernel refuses a call, which only a broken attach
 * can cause.
 */
export function createWasmHasherFactory(k: KernelInstance): HasherFactory {
  const scratch = scratchOffset(k.workerIndex);
  const state = u32At(k.memory, scratch, 8);
  const dataAt = scratch + BLOCK_BYTES;
  const blocks = u8At(k.memory, dataAt, MAX_BLOCKS_PER_CALL * BLOCK_BYTES);
  const compress = (
    words: Uint32Array,
    data: Uint8Array,
    offset: number,
    nBlocks: number,
  ): void => {
    state.set(words);
    for (let done = 0; done < nBlocks;) {
      const n = min(nBlocks - done, MAX_BLOCKS_PER_CALL);
      const from = offset + done * BLOCK_BYTES;
      blocks.set(data.subarray(from, from + n * BLOCK_BYTES));
      const status = k.exports.sk_sha256_compress(k.ctx, scratch, dataAt, n) >>> 0;
      if (status !== STATUS.ok) throw new InvariantError('hash.wasm.status', { data: { status } });
      done += n;
    }
    words.set(state);
  };
  return { id: 'sha256-wasm', create: () => createSha256(compress) };
}
