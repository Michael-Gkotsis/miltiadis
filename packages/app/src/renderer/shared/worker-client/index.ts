/**
 * The one door through which the renderer starts a Web Worker (STD-FSD-07; M0 plan 2.5, 7.6).
 *
 * @remarks
 * Owns: `startWorker`, the only `new Worker` of the renderer (the lint rule `local/single-door` keeps
 * it so), and `createWorkerClient`, typed requests to a worker.
 * Does not own: the worker's end (`src/workers/serve.ts`) or the messages of one worker.
 * Runs in: Electron renderer.
 *
 * SECURITY: a worker started here runs from the same origin, so the policy's `worker-src 'self'`
 * applies and the worker is cross-origin isolated like its page.
 */
export type { WorkerClient, WorkerClientOptions, WorkerRequestOptions } from './client.ts';
export { createWorkerClient, startWorker } from './client.ts';
export type { TerrainEngine } from '../../../workers/terrain-messages.ts';
export type {
  ClientViewshed,
  TerrainClient,
  TerrainClientDeps,
  TerrainExposure,
  TerrainLayer,
  TerrainState,
} from './terrain-client.ts';
export { createTerrainClient, terrainOpened } from './terrain-client.ts';
export type { ExchangeFormat } from '../../../workers/exchange-messages.ts';
export { readInWorker, writeInWorker } from './exchange-client.ts';
export type { JoinedTile, TileJoinRequest } from '../../../workers/tile-join-messages.ts';
export type { TileJoiner } from './tile-join-client.ts';
export { createTileJoiner } from './tile-join-client.ts';
export type { RoofMesh } from '../../../workers/standing/roofs.ts';
export type { AreaTile } from '../../../workers/standing/areas.ts';
