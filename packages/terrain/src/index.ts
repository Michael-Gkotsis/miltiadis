/**
 * Terrain engine entry point.
 *
 * @remarks
 * Owns: the grid files: their format, reader, writer, rounding of heights and content hash (`src/gridstore/`);
 * the tile cache, which holds the tiles that are read (`src/cache/`), and its ports (`src/ports/`);
 * the pool that shares work among threads: job board, worker loop and scheduler (`src/jobs/`).
 * the service that answers every question about terrain (`src/service/`) and keeps finished layers
 * (`src/layer-cache/`).
 * Does not own: the kernel module loader, the shared memory and the TypeScript twins of the kernels,
 * which are the sub-path `@miltiadis/terrain/kernels` (`src/kernels/index.ts`); the Rust kernels
 * (`crates/`); anything that formats for people.
 * Runs in: Web Worker, Node, utility process. No DOM.
 *
 * INVARIANT: imports `domain` only.
 *
 * @see docs/formats/grid-store-v1.md
 * @see docs/plans/M00-foundations.md section 2.2
 *
 * @packageDocumentation
 */

export type { OpenGridFile } from './cache/grid-file-source.ts';
export type { SharedTables, TileAddress, TileColumns } from './cache/page-table.ts';
export {
  DERIVED_KIND,
  halfOffset,
  PAGE,
  PageMap,
  payloadOf,
  sharedTables,
} from './cache/page-table.ts';
export { pinResident, unpin } from './cache/pins.ts';
export type { OpenGrid, PatchArea } from './cache/tile-cache.ts';
export { openTileCache, TileCache } from './cache/tile-cache.ts';
export { poolUse, resetPages, TilePool } from './cache/tile-pool.ts';
export type { Chunk, JobOutcome, JobRef, JobSpec, JobView } from './jobs/job-board.ts';
export { JOB_CLASS, JobBoard, NO_STREAM } from './jobs/job-board.ts';
export type { JobHandle, JobProgress } from './jobs/scheduler.ts';
export { Scheduler } from './jobs/scheduler.ts';
export type { ViewBand } from './jobs/view-bands.ts';
export { previewBands, viewBands } from './jobs/view-bands.ts';
export type { JobHandler, WorkerOptions } from './jobs/worker-loop.ts';
export { runWorker, STATUS_NO_HANDLER, STATUS_THREW } from './jobs/worker-loop.ts';
export type { TilePins } from './cache/virtual-tile.ts';
export type { ByteSource, TerrainError } from './ports/byte-source.ts';
export type { TerrainPool } from './ports/terrain-pool.ts';
export type { TileLoad, TileSource } from './ports/tile-source.ts';
export { createInlinePool } from './service/inline-pool.ts';
export type { GridFileRef, PackDescriptor } from './service/pack.ts';
export { marginsOf, packDescriptorOf } from './service/pack.ts';
export type * from './service/requests.ts';
export type { TerrainDeps, TerrainService } from './service/terrain-service.ts';
export { createTerrainService } from './service/terrain-service.ts';
export type { TerrainWorker } from './service/terrain-worker.ts';
export { createTerrainWorker } from './service/terrain-worker.ts';
export { TERRAIN_MODEL_VERSION } from './layer-cache/key.ts';
export type { HashedTile } from './gridstore/content-hash.ts';
export { GridContentHash } from './gridstore/content-hash.ts';
export type { GridHeader, GridIndex } from './gridstore/format.ts';
export {
  GRID_ENTRY_BYTES,
  GRID_HEADER_BYTES,
  GRID_VERSION,
  LAYER_KINDS,
  PAYLOAD_EXCESS_BYTES,
  PLANE,
  TILE_FLAG,
  tileBytesOf,
  tileKey,
  tileOfKey,
} from './gridstore/format.ts';
export {
  ABOVE_GROUND_MAX,
  aboveGroundOf,
  HEIGHT_MAX_CM,
  HEIGHT_MIN_CM,
  heightCmOf,
  heightTile,
  NO_ABOVE_GROUND,
  NO_HEIGHT_CM,
} from './gridstore/quantise.ts';
export { parseGridHeader, parseGridIndex } from './gridstore/reader.ts';
export type {
  CellFacts,
  GridFileSpec,
  GridTile,
  GridWriter,
  PackedCells,
} from './gridstore/writer.ts';
export { cellFacts, createGridWriter } from './gridstore/writer.ts';
