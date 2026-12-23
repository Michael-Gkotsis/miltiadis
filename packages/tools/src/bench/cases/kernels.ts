/**
 * The built kernel module as the Node cases use it.
 *
 * @remarks
 * Owns: compiling `kernels.wasm` from its place in the repository and attaching it to a new spike
 * memory.
 * Does not own: building it (`pnpm kernels:build`) or the attach (`@miltiadis/terrain/kernels`).
 * Runs in: Node 24 and 26 only.
 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  compileKernels,
  createSpikeMemory,
  instantiateKernels,
  SHA_PATTERN,
  type KernelInstance,
  type WasmModule,
} from '@miltiadis/terrain/kernels';

const MODULE = fileURLToPath(
  new URL('../../../../terrain/dist/kernels/kernels.wasm', import.meta.url),
);

export async function compileModule(): Promise<WasmModule> {
  if (!existsSync(MODULE)) throw new Error('bench: no kernel module; run `pnpm kernels:build`');
  return compileKernels(new Uint8Array(readFileSync(MODULE)));
}

/** One instance on a memory of its own. */
export async function attachKernels(): Promise<KernelInstance> {
  const attached = instantiateKernels(await compileModule(), createSpikeMemory());
  if (!attached.ok) throw new Error(attached.error.code);
  return attached.value;
}

/** A copy of the 65,536-byte SHA-256 pattern of the test region (M0 plan 10.3). */
export function shaPattern(): Uint8Array {
  const memory = createSpikeMemory();
  return new Uint8Array(memory.buffer, SHA_PATTERN.offset, SHA_PATTERN.bytes).slice();
}

/** The digest of the pattern, known from an independent source (M0 plan 10.3). */
export const PATTERN_SHA256 = '89ec97368e6d3fea139cf48bc9a1609aa22496526f0c54773c8bb9a402654b37';
