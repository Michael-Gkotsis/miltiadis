/**
 * A pool without threads: its loops take turns on the thread of the caller.
 *
 * @remarks
 * Owns: `createInlinePool`.
 * Does not own: the work of a loop (`terrain-worker.ts`).
 * Runs in: Node: unit tests and small tools. An application thread would stand still meanwhile.
 */
import { InvariantError, ok } from '@miltiadis/domain';
import type { WorkerKernels } from '../kernels/fallback.ts';
import type { ByteSource } from '../ports/byte-source.ts';
import type { TerrainPool } from '../ports/terrain-pool.ts';
import { createTerrainWorker } from './terrain-worker.ts';

/** One loop for each entry of `kernels`, which are all attached to the same memory. */
export function createInlinePool(
  kernels: readonly WorkerKernels[],
  bytes: ByteSource,
): TerrainPool {
  const workers = kernels.map((own, i) => createTerrainWorker(own, bytes, i));
  let fault: unknown;
  const loops = workers.map((worker) =>
    worker.run({
      onError(error) {
        fault ??= error;
      },
      pause: () => Promise.resolve(),
    }),
  );
  return {
    workers: workers.length,
    async open(pack) {
      for (const [i, worker] of workers.entries()) {
        const opened = await worker.open(pack, i === 0);
        if (!opened.ok) return opened;
      }
      return ok(undefined);
    },
    async close() {
      await Promise.all(loops);
      if (fault !== undefined) throw new InvariantError('terrain.worker', { cause: fault });
    },
  };
}
