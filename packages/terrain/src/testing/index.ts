/**
 * Sub-path `@miltiadis/terrain/testing`: test support for the kernel tests of `terrain` and `sim`:
 * the built kernel module, compiled, and terrain in a shared memory (`frame.ts`).
 *
 * @remarks
 * Owns: reading the module that `vitest.config.ts` provides as hex (`kernelsWasmHex`), since engine
 * tests import no Node module.
 * Does not own: the module build (`pnpm kernels:build`, which `pnpm check` runs before Vitest).
 * Runs in: Vitest workers only; never imported by product code.
 *
 * @packageDocumentation
 */
import { fromHex } from '@miltiadis/domain';
import { inject } from 'vitest';
import { compileKernels } from '../kernels/load.ts';
import type { WasmModule } from '../kernels/wasm-types.ts';

declare module 'vitest' {
  /** Values that `vitest.config.ts` hands to every test (`test.provide`). */
  export interface ProvidedContext {
    /** `packages/terrain/dist/kernels/kernels.wasm` as hex; empty when it is not built. */
    kernelsWasmHex: string;
  }
}

/** The built kernel module, compiled. Throws, naming the command to run, when it is not built. */
export async function builtKernels(): Promise<WasmModule> {
  const bytes = fromHex(inject('kernelsWasmHex'));
  if (!bytes.ok || bytes.value.length === 0) {
    throw new Error('the kernel module is not built: run `pnpm kernels:build` first');
  }
  return compileKernels(bytes.value);
}

export {
  putFrame,
  type CellsSpec,
  type FramePages,
  type FrameSpec,
  type LayerSpec,
  type PlaneSpec,
} from './frame.ts';
