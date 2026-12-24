/**
 * The `pmtiles://` protocol of the map: tiles of the archives of the pack that is on it
 * (M1 plan 2.5, 7.3).
 *
 * @remarks
 * Owns: one `pmtiles` reader for each archive of the mounted pack, the tile URLs of a mount, the
 * answer to each tile request and telling of the first read that fails at each opening.
 * Does not own: registering with MapLibre (`../index.ts`), the reads (`app-range-source.ts`) or which
 * pack is mounted (main).
 * Runs in: Electron renderer, main thread: MapLibre's worker sends its tile requests here.
 *
 * INVARIANT: every `show` makes new readers with empty caches. A rebuilt pack can keep its mount id
 * (the id is of the decoded content) while its bytes lie elsewhere, so no header or directory of an
 * earlier opening may be read from a cache.
 * SECURITY: only an archive named at the last `show` is read; any other URL fails.
 * A failed read is told only of the opening that is shown: a request that was aborted says nothing,
 * and nor does a read of a pack that has since been replaced, whose mount may be closing.
 * A reader reads the first 16 KiB of its archive once, for header and root directory, and every
 * later tile costs one range for its bytes (and one for a leaf directory it has not seen).
 */
import { DataError } from '@miltiadis/domain';
import { PMTiles, SharedPromiseCache } from 'pmtiles';
import { AppRangeSource } from './app-range-source.ts';

/** What MapLibre asks a protocol: the URL and the kind of resource it wants. */
export interface TileRequest {
  readonly url: string;
  readonly type?: string;
}

/** The answer of a protocol: the bytes, or `null` for a raster tile the archive does not hold. */
export interface TileResponse {
  readonly data: ArrayBuffer | null;
}

export interface PackProtocol {
  /** Reads the archives `files` of the mount `mountId` from now on, and no other. */
  show(mountId: string, files: readonly string[]): void;
  /** Reads nothing from now on. */
  clear(): void;
  /** The tile URL template of one archive, for a source of the style. */
  readonly tileUrl: (mountId: string, file: string) => string;
  /** The loader that MapLibre calls for a `pmtiles://` URL. */
  readonly load: (request: TileRequest, abort: AbortController) => Promise<TileResponse>;
  /** Requests and bytes read since the start, at the slots of `RangeCounter`. */
  readonly counters: Uint32Array;
}

const TILE_URL = /^pmtiles:\/\/([0-9a-z-]+\/[0-9a-z.-]+)\/(\d+)\/(\d+)\/(\d+)$/;

/**
 * Makes the protocol. `onReadFailure` hears of the first read of each opening that fails: the files
 * stopped answering, so parts of the map may stay blank.
 */
export function createPackProtocol(onReadFailure: (error: unknown) => void): PackProtocol {
  const counters = new Uint32Array(2);
  let readers = new Map<string, PMTiles>();
  let hasFailed = false;

  return {
    counters,
    show(mountId, files) {
      hasFailed = false;
      readers = new Map(
        files.map((file) => {
          const key = `${mountId}/${file}`;
          const source = new AppRangeSource(key, counters);
          return [key, new PMTiles(source, new SharedPromiseCache())];
        }),
      );
    },
    clear() {
      readers = new Map();
    },
    tileUrl: (mountId, file) => `pmtiles://${mountId}/${file}/{z}/{x}/{y}`,
    async load(request, abort) {
      const [, key = '', z, x, y] = TILE_URL.exec(request.url) ?? [];
      const opening = readers;
      const reader = opening.get(key);
      if (reader === undefined) throw new DataError('pack.tile-unknown');
      let tile: Awaited<ReturnType<PMTiles['getZxy']>>;
      try {
        tile = await reader.getZxy(Number(z), Number(x), Number(y), abort.signal);
      } catch (error) {
        // A read that requests share can be aborted by another of them, so the name counts too.
        const isAborted =
          abort.signal.aborted || (error instanceof Error && error.name === 'AbortError');
        if (opening === readers && !isAborted && !hasFailed) {
          hasFailed = true;
          onReadFailure(error);
        }
        throw error;
      }
      if (tile !== undefined) return { data: tile.data };
      // An archive holds only tiles with something in them: a vector tile is then empty, and a
      // picture is none.
      return { data: request.type === 'image' ? null : new ArrayBuffer(0) };
    },
  };
}
