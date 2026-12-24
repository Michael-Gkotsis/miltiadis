/**
 * The built kernel module as the Node cases use it.
 *
 * @remarks
 * Owns: compiling `kernels.wasm` from its place in the repository and attaching it to a new
 * memory.
 * Does not own: building it (`pnpm kernels:build`) or the attach (`@miltiadis/terrain/kernels`).
 * Runs in: Node 24 and 26 only.
 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  compileKernels,
  createSmallestMemory,
  fillShaPattern,
  instantiateKernels,
  type KernelInstance,
  type WasmMemory,
  type WasmModule,
} from '@miltiadis/terrain/kernels';

const MODULE = fileURLToPath(
  new URL('../../../../terrain/dist/kernels/kernels.wasm', import.meta.url),
);

export async function compileModule(): Promise<WasmModule> {
  if (!existsSync(MODULE)) throw new Error('bench: no kernel module; run `pnpm kernels:build`');
  return compileKernels(new Uint8Array(readFileSync(MODULE)));
}

/** One instance on `memory`, or on a small one of its own. */
export async function attachKernels(
  memory: WasmMemory = createSmallestMemory(),
): Promise<KernelInstance> {
  const attached = instantiateKernels(await compileModule(), memory);
  if (!attached.ok) throw new Error(attached.error.code);
  return attached.value;
}

/** The 65,536-byte SHA-256 pattern (M0 plan 10.3). */
export const shaPattern = (): Uint8Array => fillShaPattern(new Uint8Array(65_536));

/** The digest of the pattern, known from an independent source (M0 plan 10.3). */
export const PATTERN_SHA256 = '89ec97368e6d3fea139cf48bc9a1609aa22496526f0c54773c8bb9a402654b37';
