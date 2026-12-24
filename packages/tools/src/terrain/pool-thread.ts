/**
 * Entry file of a Node worker thread of the terrain pool.
 *
 * @remarks
 * Owns: attaching the kernels, reading the files of a pack folder, and the messages of `thread-pool.ts`.
 * Does not own: the work (`createTerrainWorker`).
 * Runs in: a Node worker thread (Node 24 and 26), started from a `.ts` file by Node's type stripping.
 */
import { parentPort, workerData } from 'node:worker_threads';
import { createTerrainWorker, type PackDescriptor } from '@miltiadis/terrain';
import { attachKernels, type WasmMemory, type WasmModule } from '@miltiadis/terrain/kernels';
import { folderBytes } from './folder-bytes.ts';

/** What each thread is told. */
export interface PoolThreadData {
  readonly memory: WasmMemory;
  /** Undefined for the TypeScript kernels. */
  readonly module: WasmModule | undefined;
  readonly folder: string;
  readonly worker: number;
}
/** The message that opens a pack; the thread answers with the result. */
export interface OpenMessage {
  readonly pack: PackDescriptor;
}

const { memory, module, folder, worker } = workerData as PoolThreadData;
const attached = attachKernels(memory, module === undefined ? {} : { module });
if (!attached.ok) throw new Error(attached.error.code);
const own = createTerrainWorker(attached.value, folderBytes(folder), worker);

parentPort?.on('message', ({ pack }: OpenMessage) => {
  void own.open(pack, worker === 0).then((result) => parentPort?.postMessage(result));
});
await own.run({
  onError(error) {
    console.error(error);
  },
});
parentPort?.close();
