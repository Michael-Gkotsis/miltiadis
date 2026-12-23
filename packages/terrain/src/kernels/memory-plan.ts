/**
 * The spike memory plan: one shared WebAssembly memory of 128 pages, its control header, eight
 * worker blocks and the test region (M0 plan 3.8, 7.2).
 *
 * @remarks
 * Owns: the derived addresses of each worker block (stack top, canary, context block, scratch
 * arena), the test region's content (plan 10.3) and `createSpikeMemory`, which writes the header and
 * the test region once, in the creator thread, before any worker attaches.
 * Does not own: the numbers themselves. Every offset and size comes from `abi.generated.ts`,
 * generated from `crates/kernels-wasm/abi.json`, the one source the Rust side and the layout hash
 * are checked against; change the JSON and regenerate, never the numbers here.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * DETERMINISM: the test region is written through typed arrays, so the host must be little-endian;
 * `createSpikeMemory` asserts it (SIM-DET-08). Integers only.
 *
 * @see docs/plans/M00-foundations.md sections 3.8, 7.2 and 10.3
 * @see ADR-0027 for one Wasm module over one shared memory
 */
import { assertLittleEndian, imul } from '@miltiadis/domain';
import { ABI_VERSION, LAYOUT, LAYOUT_HASH } from './abi.generated.ts';
import { webAssembly, type WasmMemory } from './wasm-types.ts';

/** The spike memory layout of plan 3.8, as generated from `abi.json`. */
export const SPIKE_LAYOUT: typeof LAYOUT = LAYOUT;

/** UNITS: bytes in one WebAssembly page. */
const PAGE_BYTES = 0x10000;

/** The `u16` words of the test region (plan 10.3): word `i` is `(i x 40,503 + 12,345) mod 65,536`. */
export const TEST_WORDS: { readonly offset: number; readonly count: number } = {
  offset: LAYOUT.testRegionOffset,
  count: 1_048_576,
};

/** The SHA-256 input of the test region (plan 10.3): byte `j` is `(j x 167 + 13) mod 256`. */
export const SHA_PATTERN: { readonly offset: number; readonly bytes: number } = {
  offset: LAYOUT.testRegionOffset + 2 * 1_048_576,
  bytes: 65_536,
};

/** Byte offset of worker block `index` (0 to 7). */
export function blockOffset(index: number): number {
  return LAYOUT.workerBlocksOffset + index * LAYOUT.workerBlockBytes;
}

/** The first byte above worker `index`'s private stack: its `__stack_pointer` after attach (WASM-13). */
export function stackTop(index: number): number {
  return blockOffset(index) + LAYOUT.block.stackOffset + LAYOUT.block.stackBytes;
}

/** Byte offset of worker `index`'s canary, the lowest 4 KiB of its stack. */
export function canaryOffset(index: number): number {
  return blockOffset(index) + LAYOUT.block.stackOffset;
}

/** Byte offset of worker `index`'s context block. */
export function ctxOffset(index: number): number {
  return blockOffset(index) + LAYOUT.block.ctxOffset;
}

/** Byte offset of worker `index`'s scratch arena, its only writable data region. */
export function scratchOffset(index: number): number {
  return blockOffset(index) + LAYOUT.block.scratchOffset;
}

/**
 * Creates the spike memory: shared, `initial` equal to `maximum` (128 pages, 8 MiB), with the
 * control header and the test region written. Call it once, in the creator thread; post the memory
 * to the workers afterwards, which then attach with `instantiateKernels`.
 *
 * @throws InvariantError `det.endian` on a big-endian host.
 */
export function createSpikeMemory(): WasmMemory {
  assertLittleEndian();
  const wasm = webAssembly();
  const memory = new wasm.Memory({ initial: LAYOUT.pages, maximum: LAYOUT.pages, shared: true });
  const header = new Uint32Array(memory.buffer, LAYOUT.headerOffset, LAYOUT.headerBytes / 4);
  const h = LAYOUT.header;
  header[h.magic / 4] = LAYOUT.magic;
  header[h.layoutVersion / 4] = LAYOUT.version;
  header[h.layoutHash / 4] = LAYOUT_HASH;
  header[h.abiVersion / 4] = ABI_VERSION;
  header[h.workerCapacity / 4] = LAYOUT.workerCapacity;
  header[h.workerBlockBytes / 4] = LAYOUT.workerBlockBytes;
  header[h.workerBlocksOffset / 4] = LAYOUT.workerBlocksOffset;
  header[h.testRegionOffset / 4] = LAYOUT.testRegionOffset;
  header[h.testRegionBytes / 4] = LAYOUT.testRegionBytes;
  // attachCount, cancelEpoch and the reserved words stay 0: a new memory is zero-filled.

  const words = new Uint16Array(memory.buffer, TEST_WORDS.offset, TEST_WORDS.count);
  for (let i = 0; i < TEST_WORDS.count; i += 1) {
    // `imul` wraps modulo 2^32 and the mask keeps the low 16 bits: the same as mod 65,536.
    words[i] = (imul(i, 40_503) + 12_345) & 0xffff;
  }
  const pattern = new Uint8Array(memory.buffer, SHA_PATTERN.offset, SHA_PATTERN.bytes);
  for (let j = 0; j < SHA_PATTERN.bytes; j += 1) pattern[j] = (imul(j, 167) + 13) & 0xff;
  return memory;
}

/** UNITS: bytes of the spike memory (128 pages). */
export const SPIKE_MEMORY_BYTES: number = LAYOUT.pages * PAGE_BYTES;
