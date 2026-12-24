/**
 * Reading ranges of the files of a pack (M2 plan 2.4, 7.4).
 *
 * @remarks
 * Owns: `ByteSource`, the port, and `TerrainError`, what terrain can fail with.
 * Does not own: the adapters: a ranged `fetch` in the application's workers, a file handle in Node.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * Pattern: Port and adapter (STD-PAT-06): one reader of grid files for workers and for Node.
 */
import type { Result } from '@miltiadis/domain';

/** Why there is no answer. */
export interface TerrainError {
  readonly code:
    /** The file could not be read. */
    | 'terrain.read'
    /** The bytes of a tile are damaged. */
    | 'terrain.corrupt'
    /** The layer has no such tile and it cannot be made from others. */
    | 'terrain.tile-missing'
    /** Every block of the tile pool is pinned. */
    | 'terrain.pool-full'
    /** A grid file is not one, or not of this pack. */
    | 'terrain.grid'
    /** The pack has no heights to calculate with. */
    | 'terrain.no-grid'
    /** The work heap has no room for the answer. */
    | 'terrain.heap-full'
    /** A point or a tile lies outside the pack. */
    | 'terrain.outside'
    /** The request asks for more than the kernels take: a radius, a height, a line of no length. */
    | 'terrain.request'
    /** A kernel refused its call: a fault of the program. */
    | 'terrain.kernel'
    /** Cancelled, or replaced by a newer request of its stream. */
    | 'terrain.cancelled';
}

/** Reads the bytes of files that a pack or a patch names. */
export interface ByteSource {
  /** Reads `dst.length` bytes at `offset` of `file` into `dst`, which may be a view of shared memory. */
  read(file: string, offset: number, dst: Uint8Array): Promise<Result<void, TerrainError>>;
}
