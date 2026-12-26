/**
 * The `pmtiles://` protocol of the map: tiles of the archives of the pack that is on it
 * (M1 plan 2.5, 7.3).
 *
 * @remarks
 * Owns: one `pmtiles` reader for each archive of the mounted pack and of the map sheets beside it, the tile URLs of a mount, the
 * answer to each tile request, reading tiles ahead, and telling of the first read that fails at each opening.
 * Does not own: registering with MapLibre (`../index.ts`), the reads (`app-range-source.ts`) or which
 * pack is mounted (main).
 * Runs in: Electron renderer, main thread: MapLibre's worker sends its tile requests here.
 *
 * INVARIANT: every `show` makes new readers with empty caches. A rebuilt pack can keep its mount id
 * (the id is of the decoded content) while its bytes lie elsewhere, so no header or directory of an
 * earlier opening may be read from a cache.
 * SECURITY: only an archive named at the last `show` or `showBeside` is read; any other URL fails.
 * A failed read is told only of the opening that is shown: a request that was aborted says nothing,
 * and nor does a read of a pack that has since been replaced, whose mount may be closing.
 * A reader reads the first 16 KiB of its archive once, for header and root directory, and every
 * later tile costs one range for its bytes (and one for a leaf directory it has not seen), or none when
 * it was read ahead (`tile-shelf.ts`).
 */
import { DataError } from '@miltiadis/domain';
import { PMTiles, SharedPromiseCache } from 'pmtiles';
import { AppRangeSource } from './app-range-source.ts';
import { createTileShelf, type TileBytes } from './tile-shelf.ts';

/** What MapLibre asks a protocol: the URL and the kind of resource it wants. */
export interface TileRequest {
  readonly url: string;
  readonly type?: string;
}

/** The answer of a protocol: the bytes, or `null` for a raster tile the archive does not hold. */
export interface TileResponse {
  readonly data: ArrayBuffer | null;
}

/** An archive that lies beside those of the pack. */
export interface BesideFile {
  /** Stands for the file in a tile URL. */
  readonly key: string;
  /** Its path in the mount. */
  readonly path: string;
}

export interface PackProtocol {
  /** Reads the archives `files` of the mount `mountId` from now on, and no other. */
  show(mountId: string, files: readonly string[]): void;
  /**
   * Reads these archives of the shown mount as well, each under a name of its own, and those of the call
   * before no more. A name that stays keeps its reader.
   */
  showBeside(mountId: string, files: readonly BesideFile[]): void;
  /** Reads nothing from now on. */
  clear(): void;
  /** The tile URL template of one archive, for a source of the style. */
  readonly tileUrl: (mountId: string, file: string) => string;
  /** The loader that MapLibre calls for a `pmtiles://` URL. */
  readonly load: (request: TileRequest, abort: AbortController) => Promise<TileResponse>;
  /**
   * Reads these tiles before they are asked for, the first first, and keeps their bytes. Those of an
   * earlier call that no read has begun for are left out.
   */
  readonly ahead: (urls: readonly string[]) => void;
  /** Gives up the bytes that are kept. */
  readonly forget: () => void;
  /** Requests and bytes read since the start, at the slots of `RangeCounter`. */
  readonly counters: Uint32Array;
}

/** The most bytes that are kept of tiles read ahead: some hundred vector tiles. */
const SHELF_BYTES = 8 * 1024 * 1024;
/** Tiles that are read ahead at the same time. */
const AHEAD_AT_ONCE = 4;

const TILE_URL = /^pmtiles:\/\/([0-9a-z-]+\/[0-9a-z.-]+)\/(\d+)\/(\d+)\/(\d+)$/;

/**
 * Makes the protocol. `onReadFailure` hears of the first read of each opening that fails: the files
 * stopped answering, so parts of the map may stay blank.
 */
export function createPackProtocol(onReadFailure: (error: unknown) => void): PackProtocol {
  const counters = new Uint32Array(2);
  let readers = new Map<string, PMTiles>();
  let beside = new Map<string, PMTiles>();
  let hasFailed = false;
  const shelf = createTileShelf(SHELF_BYTES);
  let waiting: string[] = [];
  let underWay = 0;

  /** The bytes of one tile from its archive. */
  async function read(url: string, signal?: AbortSignal): Promise<TileBytes> {
    const [, key = '', z, x, y] = TILE_URL.exec(url) ?? [];
    const reader = readers.get(key) ?? beside.get(key);
    if (reader === undefined) throw new DataError('pack.tile-unknown');
    const tile = await reader.getZxy(Number(z), Number(x), Number(y), signal);
    return tile?.data ?? null;
  }

  const readerOf = (path: string): PMTiles =>
    new PMTiles(new AppRangeSource(path, counters), new SharedPromiseCache());

  function readNext(): void {
    while (underWay < AHEAD_AT_ONCE) {
      const url = waiting.shift();
      if (url === undefined) return;
      underWay += 1;
      // A read that fails is told of when the map itself asks for the tile.
      void shelf
        .put(url, () => read(url))
        .finally(() => {
          underWay -= 1;
          readNext();
        });
    }
  }

  function forget(): void {
    waiting = [];
    shelf.clear();
  }

  return {
    counters,
    forget,
    ahead(urls) {
      waiting = [...urls];
      readNext();
    },
    show(mountId, files) {
      forget();
      hasFailed = false;
      beside = new Map();
      readers = new Map(
        files.map((file) => {
          const key = `${mountId}/${file}`;
          return [key, readerOf(key)];
        }),
      );
    },
    showBeside(mountId, files) {
      beside = new Map(
        files.map(({ key: name, path }) => {
          const key = `${mountId}/${name}`;
          return [key, beside.get(key) ?? readerOf(`${mountId}/${path}`)];
        }),
      );
    },
    clear() {
      forget();
      readers = new Map();
      beside = new Map();
    },
    tileUrl: (mountId, file) => `pmtiles://${mountId}/${file}/{z}/{x}/{y}`,
    async load({ url, type }, { signal }) {
      const opening = readers;
      const [, key = ''] = TILE_URL.exec(url) ?? [];
      const extra = beside.get(key);
      if (!opening.has(key) && extra === undefined) throw new DataError('pack.tile-unknown');
      let tile: TileBytes;
      try {
        const kept = await shelf.take(url);
        tile = kept === undefined ? await read(url, signal) : kept;
      } catch (error) {
        // A read that requests share can be aborted by another of them, so the name counts too.
        const isAborted = signal.aborted || (error instanceof Error && error.name === 'AbortError');
        // A sheet that was taken away meanwhile is no failure.
        const isGone = !opening.has(key) && beside.get(key) !== extra;
        if (opening === readers && !isGone && !isAborted && !hasFailed) {
          hasFailed = true;
          onReadFailure(error);
        }
        throw error;
      }
      if (tile !== null) return { data: tile };
      // An archive holds only tiles with something in them: a vector tile is then empty, and a
      // picture is none.
      return { data: type === 'image' ? null : new ArrayBuffer(0) };
    },
  };
}
