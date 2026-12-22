/**
 * Sub-path `@miltiadis/terrain/kernels`: the kernel module loader, the spike memory plan and the
 * kernel self-test (M0 plan 7.2).
 *
 * @remarks
 * Owns: the public surface of the sub-path.
 * Does not own: the Rust kernels (`crates/`); the module file, which `pnpm kernels:build` writes to
 * `packages/terrain/dist/kernels/kernels.wasm` and the host reads or fetches.
 * Runs in: Web Worker, Node worker thread, utility process. No DOM, no Node imports.
 *
 * @see docs/plans/M00-foundations.md section 7.2
 *
 * @packageDocumentation
 */

export type { KernelExports } from './abi.generated.ts';
export { ABI_VERSION, LAYOUT_HASH, STATUS } from './abi.generated.ts';
export type { ResponseLike, WasmMemory, WasmModule } from './wasm-types.ts';
export {
  SHA_PATTERN,
  SPIKE_LAYOUT,
  SPIKE_MEMORY_BYTES,
  TEST_WORDS,
  blockOffset,
  canaryOffset,
  createSpikeMemory,
  ctxOffset,
  scratchOffset,
  stackTop,
} from './memory-plan.ts';
export type { KernelAttachError, KernelInstance } from './load.ts';
export { compileKernels, defaultStackPointer, instantiateKernels } from './load.ts';
export type { SelfTestResult, StackStressJob, StackStressResult } from './self-test.ts';
export { canaryIntact, checksumU16Ts, runSelfTest, stressStack } from './self-test.ts';
