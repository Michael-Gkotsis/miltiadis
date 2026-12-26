/**
 * Putting tiles of several packs together in a worker of their own (M16 plan T04).
 *
 * @remarks
 * Owns: `createTileJoiner`: the worker, started with the first tile and again after it failed.
 * Does not own: the worker (`../../../workers/tile-join.worker.ts`) or which tiles need it
 * (`shared/map-adapter`).
 * Runs in: Electron renderer.
 */
import { DataError } from '@miltiadis/domain';
import type {
  JoinedTile,
  TileJoinReply,
  TileJoinRequest,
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
  /** Ends the worker; the next tile starts one again. */
  readonly close: () => void;
}

export function createTileJoiner(): TileJoiner {
  let client: WorkerClient<TileJoinRequest, TileJoinReply> | null = null;
  const close = (): void => {
    client?.close();
    client = null;
  };
  return {
    async join(request) {
      client ??= createWorkerClient(workerUrl, { onFault: close });
      const reply = await client.request(request);
      if (!reply.ok) throw new DataError('pack.tile-unknown');
      return reply.tile;
    },
    close,
  };
}
