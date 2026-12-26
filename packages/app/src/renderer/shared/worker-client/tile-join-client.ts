/**
 * Making tiles that no archive has in a worker of their own: tiles of several packs (M16 plan T04), and the
 * ground and the buildings of the map in 3D (M17).
 *
 * @remarks
 * Owns: `createTileJoiner`: the worker, started with the first tile and again after it failed.
 * Does not own: the worker (`../../../workers/tile-join.worker.ts`) or which tiles need it
 * (`shared/map-adapter`).
 * Runs in: Electron renderer.
 */
import { DataError } from '@miltiadis/domain';
import type { RoofMesh } from '../../../workers/standing/roofs.ts';
import type {
  GroundRequest,
  JoinedTile,
  RoofRequest,
  TileJoinReply,
  TileJoinRequest,
  TileRequest,
} from '../../../workers/tile-join-messages.ts';
import workerUrl from '../../../workers/tile-join.worker.ts?worker&url';
import { createWorkerClient, type WorkerClient } from './client.ts';

/** The one who puts tiles together. */
export interface TileJoiner {
  /**
   * One tile from its parts.
   *
   * @throws DataError `pack.tile-unknown` when a part cannot be read.
   */
  readonly join: (request: TileJoinRequest) => Promise<JoinedTile>;
  /** One tile of the ground of the map in 3D; it throws as `join` does. */
  readonly ground: (request: Omit<GroundRequest, 'kind'>) => Promise<ImageBitmap>;
  /** The bodies of the measured buildings of one tile, null for none; it throws as `join` does. */
  readonly roofs: (request: Omit<RoofRequest, 'kind'>) => Promise<RoofMesh | null>;
  /** Ends the worker; the next tile starts one again. */
  readonly close: () => void;
}

export function createTileJoiner(): TileJoiner {
  let client: WorkerClient<TileRequest, TileJoinReply> | null = null;
  const close = (): void => {
    client?.close();
    client = null;
  };
  const made = async (request: TileRequest) => {
    client ??= createWorkerClient(workerUrl, { onFault: close });
    const reply = await client.request(request);
    if (!reply.ok) throw new DataError('pack.tile-unknown');
    return reply.tile;
  };
  // SAFETY: the worker answers each kind of request with its own kind of tile.
  return {
    join: (request) => made(request) as Promise<JoinedTile>,
    ground: (request) => made({ ...request, kind: 'ground' }) as Promise<ImageBitmap>,
    roofs: (request) => made({ ...request, kind: 'roofs' }) as Promise<RoofMesh | null>,
    close,
  };
}
