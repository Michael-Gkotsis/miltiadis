/**
 * The threads that run terrain work, as the service sees them (M2 plan 2.3, 2.4).
 *
 * @remarks
 * Owns: `TerrainPool`, the port.
 * Does not own: the threads: Web Workers in the application, worker threads in the tools, loops on the
 * thread of a test (`../service/inline-pool.ts`); handing out work, which goes through the shared memory.
 * Runs in: every runtime. No DOM, no Node imports.
 */
import type { Result } from '@miltiadis/domain';
import type { PackDescriptor } from '../service/pack.ts';
import type { TerrainError } from './byte-source.ts';

/** Workers on one shared memory, each running `createTerrainWorker`. */
export interface TerrainPool {
  readonly workers: number;
  /** Opens the pack in every worker, in the first one before the others. */
  open(pack: PackDescriptor): Promise<Result<void, TerrainError>>;
  /** Waits until the workers have ended; the service has stopped the board before. */
  close(): Promise<void>;
}
