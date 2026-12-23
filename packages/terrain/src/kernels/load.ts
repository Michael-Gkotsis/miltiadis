/**
 * The kernel loader: compiles the kernel module and attaches one instance per thread to the shared
 * spike memory (M0 plan 4.4 steps 1 to 4, 7.2; IMP-01 in miniature).
 *
 * @remarks
 * Owns: `compileKernels`, `instantiateKernels`, `defaultStackPointer`, the attach checks (heap base, header against the
 * generated ABI and the module's own answers), the slot claim with `Atomics.add`, the private stack
 * (WASM-13), the context block and the canary.
 * Does not own: the self-test (step 5, `self-test.ts`); the addresses (`memory-plan.ts`); creating
 * the memory or the threads (the host).
 * Runs in: every runtime that runs kernels: Web Worker, Node worker thread, utility process. No DOM,
 * no Node imports.
 *
 * THREAD: each thread that calls kernels attaches once and uses only its own block. Its exports
 * write only that block's context and scratch arena and read the test region, which no thread writes
 * after `createSpikeMemory`. The slot comes from `Atomics.add` on the header's `attachCount`, so two
 * threads never receive the same block.
 *
 * @see docs/plans/M00-foundations.md sections 3.8, 4.4 and 7.2
 * @see ADR-0027 for one Wasm module over one shared memory
 */
import { err, ok, type Result } from '@miltiadis/domain';
import {
  ABI_VERSION,
  EXPORT_NAMES,
  LAYOUT,
  LAYOUT_HASH,
  type KernelExports,
} from './abi.generated.ts';
import { canaryOffset, ctxOffset, scratchOffset, stackTop } from './memory-plan.ts';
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

/** One thread's attached kernel instance. */
export interface KernelInstance {
  /** The block this thread owns, 0 to 7. */
  readonly workerIndex: number;
  /** Byte offset of the context block; the first argument of every kernel call. */
  readonly ctx: number;
  /** The module's exports, typed from `abi.json`. Results are `u32`: read them with `>>> 0`. */
  readonly exports: KernelExports;
  /** The 16 counter slots of the context block (a view into the shared memory). */
  readonly counters: Uint32Array;
  /**
   * The shared memory. Not in plan 7.2: adapters such as the Wasm hasher (`sim`) copy their input
   * into this thread's scratch arena through it.
   */
  readonly memory: WasmMemory;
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

/** Whether `exports` has every export of `abi.json` with the right kind. */
function hasKernelExports(exports: Readonly<Record<string, unknown>>): boolean {
  return EXPORT_NAMES.every((name) => {
    const value = exports[name];
    return name.startsWith('__')
      ? typeof value === 'object' && value !== null && 'value' in value
      : typeof value === 'function';
  });
}

/** Word index of a header field in a `u32` or `i32` view that starts at the header. */
const word = (byteOffset: number): number => byteOffset / 4;

/**
 * Attaches one instance of `module` to the spike `memory` for the calling thread (plan 4.4 steps 1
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
  if (exports.__heap_base.value >>> 0 > LAYOUT.linkerEnd) {
    return err({ code: 'kernel.attach.heap-base' });
  }

  // Step 2: the header was written for this layout and this ABI, and so was the module.
  const header = new Uint32Array(memory.buffer, LAYOUT.headerOffset, LAYOUT.headerBytes / 4);
  const h = LAYOUT.header;
  if (header[word(h.magic)] !== LAYOUT.magic) {
    return err({ code: 'kernel.attach.layout-mismatch', field: 'magic' });
  }
  if (header[word(h.layoutVersion)] !== LAYOUT.version) {
    return err({ code: 'kernel.attach.layout-mismatch', field: 'layoutVersion' });
  }
  if (header[word(h.layoutHash)] !== LAYOUT_HASH || exports.layout_hash() >>> 0 !== LAYOUT_HASH) {
    return err({ code: 'kernel.attach.layout-mismatch', field: 'layoutHash' });
  }
  if (header[word(h.abiVersion)] !== ABI_VERSION || exports.abi_version() >>> 0 !== ABI_VERSION) {
    return err({ code: 'kernel.attach.layout-mismatch', field: 'abiVersion' });
  }

  // Step 3: claim a block. THREAD: the old value of the atomic add is this thread's index alone.
  const control = new Int32Array(memory.buffer, LAYOUT.headerOffset, LAYOUT.headerBytes / 4);
  const index = Atomics.add(control, word(h.attachCount), 1);
  if (index >= LAYOUT.workerCapacity) return err({ code: 'kernel.attach.no-slot' });

  // Step 4: the private stack, the context block and the canary.
  exports.__stack_pointer.value = stackTop(index);
  const ctx = ctxOffset(index);
  new Uint8Array(memory.buffer, ctx, LAYOUT.block.ctxBytes).fill(0);
  const context = new Uint32Array(memory.buffer, ctx, LAYOUT.block.ctxBytes / 4);
  context[word(LAYOUT.ctx.scratchBase)] = scratchOffset(index);
  context[word(LAYOUT.ctx.scratchBytes)] = LAYOUT.block.scratchBytes;
  context[word(LAYOUT.ctx.workerIndex)] = index;
  new Uint8Array(memory.buffer, canaryOffset(index), LAYOUT.block.canaryBytes).fill(
    LAYOUT.block.canaryByte,
  );
  const counters = new Uint32Array(memory.buffer, ctx + LAYOUT.ctx.counters, LAYOUT.counterSlots);
  return ok({ workerIndex: index, ctx, exports, counters, memory });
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
