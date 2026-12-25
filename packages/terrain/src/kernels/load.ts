/**
 * The kernel loader: compiles the kernel module and attaches one instance per thread to the shared
 * memory (M0 plan 4.4 steps 1 to 4; M2 plan 3.5).
 *
 * @remarks
 * Owns: `compileKernels`, `instantiateKernels`, `claimWorkerBlock`, `defaultStackPointer`, the attach checks
 * (heap base, header against the generated ABI and the module's own answers), the slot claim with
 * `Atomics.add`, the private stack (WASM-13), the context block and the canary.
 * Does not own: the self-test (step 5, `self-test.ts`); the addresses
 * (`../memory/views.ts`); creating the memory (`../memory/create-memory.ts`) or the threads (the host).
 * Runs in: every runtime that runs kernels: Web Worker, Node worker thread, utility process. No DOM,
 * no Node imports.
 *
 * THREAD: each thread that calls kernels attaches once and uses only its own block. Its exports write only
 * that block's context and scratch arena, and the ranges that a job gives it. The slot comes from
 * `Atomics.add` on the header's `attachCount`, so two threads never receive the same block.
 *
 * @see docs/formats/memory-layout-v2.md
 * @see docs/plans/M00-foundations.md section 4.4
 * @see ADR-0027 for one Wasm module over one shared memory
 */
import { err, ok, type Result } from '@miltiadis/domain';
import {
  HEADER,
  LAYOUT_HASH,
  LAYOUT_MAGIC,
  LAYOUT_VERSION,
  PARTS,
  REGIONS,
  SIZES,
  WORKER_CONTEXT,
} from '@miltiadis/domain/layout';
import {
  canaryOffset,
  contextOffset,
  headerWord,
  i32At,
  scratchOffset,
  stackTop,
  u32At,
  u8At,
} from '../memory/views.ts';
import { ABI_VERSION, EXPORT_NAMES, type KernelExports } from './abi.generated.ts';
import { webAssembly, type ResponseLike, type WasmMemory, type WasmModule } from './wasm-types.ts';

/** Why an attach was refused (plan 7.2). The caller logs `kernel.selftest` and uses TypeScript. */
export type KernelAttachError =
  | {
      readonly code: 'kernel.attach.layout-mismatch';
      readonly field: 'magic' | 'layoutVersion' | 'layoutHash' | 'abiVersion';
    }
  | { readonly code: 'kernel.attach.no-slot' }
  | { readonly code: 'kernel.attach.heap-base' }
  | { readonly code: 'kernel.attach.instantiate' };

/** The block of the shared memory that one thread owns. */
export interface WorkerBlock {
  /** The block this thread owns, 0 to 7. */
  readonly workerIndex: number;
  /** Byte offset of the context block; the first argument of every kernel call. */
  readonly ctx: number;
  /** The 48 counter slots of the context block (a view into the shared memory). */
  readonly counters: Uint32Array;
  /**
   * The shared memory. Not in plan 7.2: adapters such as the Wasm hasher (`sim`) copy their input
   * into this thread's scratch arena through it.
   */
  readonly memory: WasmMemory;
}

/** One thread's attached kernel instance. */
export interface KernelInstance extends WorkerBlock {
  /** The module's exports, typed from `abi.json`. Results are `u32`: read them with `>>> 0`. */
  readonly exports: KernelExports;
}

/**
 * Compiles the kernel module from its bytes, or from a `Response` of `fetch` (streamed where the
 * runtime offers `WebAssembly.compileStreaming`; the response must then carry `application/wasm`).
 */
export async function compileKernels(
  source: ResponseLike | Promise<ResponseLike> | Uint8Array,
): Promise<WasmModule> {
  const wasm = webAssembly();
  if (source instanceof Uint8Array) return wasm.compile(source);
  if (wasm.compileStreaming !== undefined) return wasm.compileStreaming(source);
  return wasm.compile(new Uint8Array(await (await source).arrayBuffer()));
}

/** Counter slots of a context block. */
const COUNTER_SLOTS = (WORKER_CONTEXT.reserved - WORKER_CONTEXT.counters) / 4;

/** Whether `exports` has every export of `abi.json` with the right kind. */
function hasKernelExports(exports: Readonly<Record<string, unknown>>): boolean {
  return EXPORT_NAMES.every((name) => {
    const value = exports[name];
    return name.startsWith('__')
      ? typeof value === 'object' && value !== null && 'value' in value
      : typeof value === 'function';
  });
}

const mismatch = (
  field: Extract<KernelAttachError, { field: string }>['field'],
): Result<never, KernelAttachError> => err({ code: 'kernel.attach.layout-mismatch', field });

/** Checks that the header was written for this layout and this ABI (plan 4.4 step 2). */
function checkHeader(memory: WasmMemory): Result<void, KernelAttachError> {
  if (headerWord(memory, HEADER.magic) !== LAYOUT_MAGIC) return mismatch('magic');
  if (headerWord(memory, HEADER.layoutVersion) !== LAYOUT_VERSION) return mismatch('layoutVersion');
  if (headerWord(memory, HEADER.layoutHash) !== LAYOUT_HASH) return mismatch('layoutHash');
  if (headerWord(memory, HEADER.abiVersion) !== ABI_VERSION) return mismatch('abiVersion');
  return ok(undefined);
}

/**
 * Claims a block for the calling thread and writes its context and canary (plan 4.4 steps 2 to 4 without a
 * module): all that the TypeScript kernels need. A claimed block stays claimed.
 */
export function claimWorkerBlock(memory: WasmMemory): Result<WorkerBlock, KernelAttachError> {
  const header = checkHeader(memory);
  if (!header.ok) return header;
  // THREAD: the old value of the atomic add is this thread's index alone.
  const attachCount = i32At(memory, PARTS.header.offset + HEADER.attachCount, 1);
  const workerIndex = Atomics.add(attachCount, 0, 1);
  if (workerIndex >= SIZES.workerCapacity) return err({ code: 'kernel.attach.no-slot' });
  const ctx = contextOffset(workerIndex);
  const context = u32At(memory, ctx, WORKER_CONTEXT.BYTES / 4).fill(0);
  context[WORKER_CONTEXT.scratchBase / 4] = scratchOffset(workerIndex);
  context[WORKER_CONTEXT.scratchBytes / 4] = SIZES.scratchBytes;
  context[WORKER_CONTEXT.workerIndex / 4] = workerIndex;
  u8At(memory, canaryOffset(workerIndex), SIZES.canaryBytes).fill(SIZES.canaryByte);
  const counters = u32At(memory, ctx + WORKER_CONTEXT.counters, COUNTER_SLOTS);
  return ok({ workerIndex, ctx, counters, memory });
}

/**
 * Attaches one instance of `module` to `memory` for the calling thread (plan 4.4 steps 1
 * to 4). Call once per thread, then `runSelfTest`.
 *
 * Steps: instantiate with `{ env: { memory } }` and check `__heap_base`; compare the header's
 * `magic`, `layoutVersion`, `layoutHash` and `abiVersion` with the generated ABI and with the
 * module's `layout_hash()` and `abi_version()`; claim a block with `Atomics.add`; move the stack
 * pointer into the block (WASM-13), write the context block and fill the 4 KiB canary with `0xA5`.
 *
 * A refused attach that has already claimed a slot keeps it claimed: the slot count only grows.
 */
export function instantiateKernels(
  module: WasmModule,
  memory: WasmMemory,
): Result<KernelInstance, KernelAttachError> {
  const wasm = webAssembly();
  let raw: Readonly<Record<string, unknown>>;
  try {
    raw = new wasm.Instance(module, { env: { memory } }).exports;
  } catch {
    return err({ code: 'kernel.attach.instantiate' });
  }
  if (!hasKernelExports(raw)) return err({ code: 'kernel.attach.instantiate' });
  // SAFETY: hasKernelExports checked every name and kind of abi.json just above.
  const exports = raw as unknown as KernelExports;

  // Step 1: the linker's data and default stack end below the control header.
  if (exports.__heap_base.value >>> 0 > REGIONS.linker.bytes) {
    return err({ code: 'kernel.attach.heap-base' });
  }

  // Step 2: the header was written for this layout and this ABI, and so was the module.
  const header = checkHeader(memory);
  if (!header.ok) return header;
  if (exports.layout_hash() >>> 0 !== LAYOUT_HASH) return mismatch('layoutHash');
  if (exports.abi_version() >>> 0 !== ABI_VERSION) return mismatch('abiVersion');

  // Steps 3 and 4: a block, and the private stack in it.
  const block = claimWorkerBlock(memory);
  if (!block.ok) return block;
  exports.__stack_pointer.value = stackTop(block.value.workerIndex);
  return ok({ ...block.value, exports });
}

/**
 * The stack pointer that the linker gave the module: the one stack all instances share until
 * `instantiateKernels` moves each to its own (WASM-13). For control runs only.
 */
export function defaultStackPointer(module: WasmModule, memory: WasmMemory): number {
  const { exports } = new (webAssembly().Instance)(module, { env: { memory } });
  // SAFETY: the same module that `instantiateKernels` accepted, whose exports it checked.
  return (exports as unknown as KernelExports).__stack_pointer.value;
}
