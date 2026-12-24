/**
 * Typed views on the shared memory, and the addresses inside a worker block (M2 plan 3.5; PERF-MEM-01).
 *
 * @remarks
 * Owns: `u8At`, `u16At`, `i32At`, `u32At`, the only code of the engines that puts a view on a kernel
 * memory; `writeRecord`; the addresses of a worker's stack, canary, context and scratch.
 * Does not own: the offsets (`@miltiadis/domain/layout`, generated); creating the memory
 * (`create-memory.ts`); attaching a kernel instance (`../kernels/load.ts`).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * DETERMINISM: views have the byte order of the host, which `createTerrainMemory` asserts is
 * little-endian (SIM-DET-08).
 */
import { PARTS, REGIONS, SIZES } from '@miltiadis/domain/layout';
import type { WasmMemory } from '../kernels/wasm-types.ts';

/** `count` bytes at `offset`. */
export const u8At = (memory: WasmMemory, offset: number, count: number): Uint8Array =>
  new Uint8Array(memory.buffer, offset, count);

/** `count` words of 16 bits at `offset`. */
export const u16At = (memory: WasmMemory, offset: number, count: number): Uint16Array =>
  new Uint16Array(memory.buffer, offset, count);

/** `count` signed words of 32 bits at `offset`; the type that `Atomics.wait` takes. */
export const i32At = (memory: WasmMemory, offset: number, count: number): Int32Array =>
  new Int32Array(memory.buffer, offset, count);

/** `count` words of 32 bits at `offset`. */
export const u32At = (memory: WasmMemory, offset: number, count: number): Uint32Array =>
  new Uint32Array(memory.buffer, offset, count);

/** Clears the record at `offset` and sets fields of it, by the names of its generated layout. */
export function writeRecord<const L extends Readonly<Record<'BYTES', number>>>(
  memory: WasmMemory,
  offset: number,
  layout: L,
  fields: Readonly<Partial<Record<Exclude<keyof L, 'BYTES'>, number>>>,
): void {
  const words = u32At(memory, offset, layout.BYTES / 4).fill(0);
  for (const [name, value] of Object.entries(fields)) {
    words[Number(layout[name as keyof L]) / 4] = Number(value);
  }
}

/** The word at `field` of the header. */
export const headerWord = (memory: WasmMemory, field: number): number =>
  u32At(memory, PARTS.header.offset + field, 1)[0] ?? 0;

/** Byte offset of worker block `index` (0 to 7). */
export const blockOffset = (index: number): number =>
  REGIONS.workerBlocks.offset + index * SIZES.workerBlockBytes;

/** The first byte above worker `index`'s private stack: its `__stack_pointer` after attach (WASM-13). */
export const stackTop = (index: number): number => blockOffset(index) + SIZES.stackBytes;

/** Byte offset of worker `index`'s canary, the low end of its stack. */
export const canaryOffset = (index: number): number => blockOffset(index);

/** Byte offset of worker `index`'s context. */
export const contextOffset = (index: number): number => blockOffset(index) + SIZES.contextAt;

/** Byte offset of worker `index`'s scratch arena, of `SIZES.scratchBytes`. */
export const scratchOffset = (index: number): number => blockOffset(index) + SIZES.scratchAt;
