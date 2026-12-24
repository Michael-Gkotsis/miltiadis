/**
 * One worker of the terrain pool: it opens the pack that it is told and runs chunks until the pool ends (M2
 * plan 2.5).
 *
 * @remarks
 * Owns: `createTerrainWorker`.
 * Does not own: the thread and its messages (`TerrainPool` in the application and the tools); the chunks
 * (`../jobs/terrain-jobs.ts`).
 * Runs in: terrain workers, Node; on the thread of the caller in tests. No DOM, no Node imports.
 */
import { err, InvariantError, ok, type Result } from '@miltiadis/domain';
import { sharedTables } from '../cache/page-table.ts';
import { openTileCache, type TileCache } from '../cache/tile-cache.ts';
import { resetPages } from '../cache/tile-pool.ts';
import { JobBoard } from '../jobs/job-board.ts';
import { terrainHandlers } from '../jobs/terrain-jobs.ts';
import { runWorker, type WorkerOptions } from '../jobs/worker-loop.ts';
import type { WorkerKernels } from '../kernels/fallback.ts';
import type { ByteSource, TerrainError } from '../ports/byte-source.ts';
import { openGrid, type PackDescriptor } from './pack.ts';

/** One worker. */
export interface TerrainWorker {
  /**
   * Reads the indexes of a pack, whose tiles later jobs read. The first worker of the pool goes ahead of the
   * others and empties the tile pool; no job may run meanwhile.
   */
  open(pack: PackDescriptor, isFirst: boolean): Promise<Result<void, TerrainError>>;
  /** Runs chunks; resolves when the pool is stopped. */
  run(options?: Pick<WorkerOptions, 'onError' | 'pause'>): Promise<void>;
}

/** The worker number `worker` of the pool, counted from 0, on the memory of `kernels`. */
export function createTerrainWorker(
  kernels: WorkerKernels,
  bytes: ByteSource,
  worker: number,
): TerrainWorker {
  let cache: TileCache | undefined;
  const handlers = terrainHandlers(kernels, () => {
    if (cache === undefined) throw new InvariantError('terrain.no-pack');
    return cache;
  });
  return {
    async open(pack, isFirst) {
      const grid = await openGrid(pack, bytes);
      if (!grid.ok) return grid;
      if (isFirst && !resetPages(sharedTables(kernels.memory))) {
        return err({ code: 'terrain.pool-full' });
      }
      cache = openTileCache(kernels, grid.value, bytes);
      return ok(undefined);
    },
    run: (options = {}) =>
      runWorker(new JobBoard(kernels.memory), { worker, handlers, ...options }),
  };
}
