/**
 * The terrain service on Node worker threads, for the headless commands, the benchmarks and the tests.
 *
 * @remarks
 * Owns: `openTerrain`: the memory, the threads, and the service with a pack folder open.
 * Does not own: the service (`@miltiadis/terrain`); what a thread does (`pool-thread.ts`).
 * Runs in: Node 24 and 26 only.
 */
import { once } from 'node:events';
import { Worker } from 'node:worker_threads';
import { ok, type Result } from '@miltiadis/domain';
import {
  createTerrainService,
  packDescriptorOf,
  type TerrainError,
  type TerrainPool,
  type TerrainService,
} from '@miltiadis/terrain';
import {
  createTerrainMemory,
  MEMORY_CLASSES,
  type MemorySizes,
  type WasmMemory,
} from '@miltiadis/terrain/kernels';
import { compileModule } from '../bench/cases/kernels.ts';
import { readManifestOf } from '../pack/verify.ts';
import { folderBytes } from './folder-bytes.ts';
import type { OpenMessage, PoolThreadData } from './pool-thread.ts';

/** How the terrain is opened. */
export interface OpenOptions {
  readonly threads: number;
  readonly kernels: 'wasm' | 'ts';
  /** The small memory class by default. */
  readonly sizes?: MemorySizes;
}

async function threadPool(
  memory: WasmMemory,
  folder: string,
  { threads, kernels }: OpenOptions,
): Promise<TerrainPool> {
  const module = kernels === 'wasm' ? await compileModule() : undefined;
  const workers = Array.from({ length: threads }, (_, worker) => {
    const workerData: PoolThreadData = { memory, module, folder, worker };
    return new Worker(new URL('./pool-thread.ts', import.meta.url), { workerData });
  });
  const ended = workers.map((worker) => once(worker, 'exit'));
  const openIn = async (worker: Worker, message: OpenMessage) => {
    const answer = once(worker, 'message');
    worker.postMessage(message);
    return ((await answer) as [Result<void, TerrainError>])[0];
  };
  return {
    workers: threads,
    async open(pack) {
      const [first, ...others] = workers;
      if (first === undefined) throw new Error('a terrain pool needs a thread');
      const opened = await openIn(first, { pack });
      if (!opened.ok) return opened;
      const rest = await Promise.all(others.map((worker) => openIn(worker, { pack })));
      return rest.find((result) => !result.ok) ?? ok(undefined);
    },
    async close() {
      await Promise.all(ended);
    },
  };
}

/** The service with the pack in `folder` open. */
export async function openTerrain(folder: string, options: OpenOptions): Promise<TerrainService> {
  const manifest = readManifestOf(folder);
  if (typeof manifest === 'string') throw new Error(manifest);
  const pack = packDescriptorOf(manifest);
  if (pack === undefined) throw new Error('the pack has no analysis grid');
  const memory = createTerrainMemory(options.sizes ?? MEMORY_CLASSES.small);
  if (!memory.ok) throw new Error(memory.error.code);
  const pool = await threadPool(memory.value, folder, options);
  const bytes = folderBytes(folder);
  const service = createTerrainService({ memory: memory.value, pool, bytes });
  const opened = await service.openPack(pack);
  if (opened.ok) return service;
  await service.dispose();
  throw new Error(opened.error.code);
}
