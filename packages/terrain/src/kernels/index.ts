/**
 * Sub-path `@miltiadis/terrain/kernels`: the kernel module loader, the shared memory and the
 * kernel self-test (M0 plan 7.2; M2 plan 3.5, 3.6).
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
export { ABI_VERSION, STATUS } from './abi.generated.ts';
export type { ResponseLike, WasmMemory, WasmModule } from './wasm-types.ts';
export type { KernelAttachError, KernelInstance, WorkerBlock } from './load.ts';
export type { AttachOptions, KernelFault, WorkerKernels } from './fallback.ts';
export { attachKernels } from './fallback.ts';
export type { KernelName, KernelSet } from './kernel-set.ts';
export { KERNELS, wasmKernelSet } from './kernel-set.ts';
export { tsKernelSet } from './ts/kernel-set.ts';
export type { CapturedRegion, KernelCapture, ReplayResult } from './capture.ts';
export { captureCall, captureEnd, readCapture, replayCapture, writeCapture } from './capture.ts';
export { compileKernels, defaultStackPointer, instantiateKernels } from './load.ts';
export type { SelfTestResult, StackStressJob, StackStressResult } from './self-test.ts';
export {
  canaryIntact,
  checksumU16Ts,
  fillShaPattern,
  fillTestWords,
  runSelfTest,
  stressStack,
} from './self-test.ts';
export type {
  MemoryClass,
  MemoryError,
  MemoryFacts,
  MemorySizes,
} from '../memory/create-memory.ts';
export {
  createSmallestMemory,
  createTerrainMemory,
  MEMORY_CLASSES,
  memoryClassFor,
} from '../memory/create-memory.ts';
export { headerWord, scratchOffset, u16At, u32At, u8At, writeRecord } from '../memory/views.ts';
export type { HeapLease, WorkHeap } from '../memory/work-heap.ts';
export { createWorkHeap } from '../memory/work-heap.ts';
export type { LedgerEntry, MemoryLedger } from '../memory/ledger.ts';
export { createMemoryLedger } from '../memory/ledger.ts';
export { tileCases } from './self-test-tiles.ts';
export type { TileCells } from './ts/predictor.ts';
export { crc32Ts } from './ts/crc32.ts';
export { COMPRESSOR, decodeTileTs, filterTileTs, PREDICTOR } from './ts/tile-codec.ts';
export type { ChildTile, ReducedTile } from './ts/pyramid.ts';
export { PYRAMID_RULE, reduceTilesTs } from './ts/pyramid.ts';
export type { UpsamplePlace, UpsampleSource } from './ts/upsample.ts';
export { upsampleTileTs } from './ts/upsample.ts';
export type { LosPair, LosRules, Sight } from './ts/los.ts';
export { isRay, LOS_FLAG, stepsOf } from './ts/los.ts';
export { LOS_CALL, MAX_LOS_PAIRS } from './ts/los-calls.ts';
export { NO_PAGE } from './ts/pinned-tiles.ts';
export { NO_HEIGHT } from './ts/tile-cursor.ts';
