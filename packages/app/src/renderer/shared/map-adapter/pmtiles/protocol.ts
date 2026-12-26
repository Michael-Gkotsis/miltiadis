/**
 * The `pmtiles://` protocol of the map: tiles of the archives of the packs that are on it
 * (M1 plan 2.5, 7.3; M16 plan T03, T04).
 *
 * @remarks
 * Owns: one `pmtiles` reader for each archive of each pack on the map, the one tile URL of a layer, the
 * answer to each tile request, reading tiles ahead, and telling of the first read of a pack that fails at each
 * opening.
 * Does not own: registering with MapLibre (`../index.ts`), the reads (`app-range-source.ts`), which pack gives
 * which ground (`pack-ground.ts`), putting tiles together (`shared/worker-client`) or which packs are mounted
 * (main).
 * Runs in: Electron renderer, main thread: MapLibre's worker sends its tile requests here.
 *
 * A URL names a layer and never a pack, so however many packs lie on the map, it has one source for each
 * layer, and the limits on its tiles hold for all packs together. A tile that lies whole in one pack is the
 * bytes of its archive as they are; only one that an edge crosses is put together.
 *
 * INVARIANT: every opening makes new readers with empty caches. A rebuilt pack can keep its mount id
 * (the id is of the decoded content) while its bytes lie elsewhere, so no header or directory of an
 * earlier opening may be read from a cache. A pack that stays on the map keeps its readers.
 * INVARIANT: a tile is of the packs that are on the map when it is given out: one that was read while they
 * changed is read again.
 * SECURITY: only an archive named at the last `show` is read; any other URL fails.
 * A failed read is told only of a pack that is on the map: a request that was aborted says nothing,
 * and nor does a read of a pack that has since been replaced, whose mount may be closing.
 * A reader reads the first 16 KiB of its archive once, for header and root directory, and every
 * later tile costs one range for its bytes (and one for a leaf directory it has not seen), or none when
 * it was read ahead (`tile-shelf.ts`).
 */
import { DataError } from '@miltiadis/domain';
import { PMTiles, SharedPromiseCache } from 'pmtiles';
import type { TileJoiner } from '../../worker-client/index.ts';
import { AppRangeSource } from './app-range-source.ts';
import { layerOf, partsOf, type GroundPack, type TileLayer, type TilePart } from './pack-ground.ts';
import { createTileShelf, type TileBytes } from './tile-shelf.ts';

/** What MapLibre asks a protocol: the URL and the kind of resource it wants. */
export interface TileRequest {
  readonly url: string;
  readonly type?: string;
}

/** The answer of a protocol: the tile, or `null` for a raster tile that no archive holds. */
export interface TileResponse {
  readonly data: TileBytes;
}

/** A pack on the map. */
export interface TilePack extends GroundPack {
  /** The same object for as long as the pack is open, and another for every later opening. */
  readonly opening: object;
}

export interface PackProtocol {
  /**
   * Reads the archives of `packs` from now on, and no other. Where two share ground, the earlier one
   * counts.
   */
  show(packs: readonly TilePack[]): void;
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

const TILE_URL = /^pmtiles:\/\/(map|packs)\/([a-z]+)\/(\d+)\/(\d+)\/(\d+)$/;
const KINDS = {
  basemap: 'features',
  contours: 'features',
  elevation: 'heights',
  imagery: 'photo',
  objects: 'features',
  raised: 'heights',
} as const satisfies Record<TileLayer, string>;
const isLayer = (key: string): key is keyof typeof KINDS => Object.hasOwn(KINDS, key);

/** The tile URL template of a layer, for a source of the style. */
export const tileUrlOf = (key: TileLayer): string => `pmtiles://map/${key}/{z}/{x}/{y}`;

/** The same without an overview: for reading what lies on the ground, such as its roads. */
export const packTileUrlOf = (key: TileLayer): string => `pmtiles://packs/${key}/{z}/{x}/{y}`;

/** The URL of one tile of a template. */
export const tileAt = (template: string, z: number, x: number, y: number): string =>
  template.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y));

/** A pack on the map with the readers of its archives, by the key of the layer. */
interface OpenPack extends TilePack {
  readonly readers: ReadonlyMap<string, PMTiles>;
  /** Aborted when the pack leaves the map, so that no read asks for a mount that is being closed. */
  readonly left: AbortController;
  hasFailed: boolean;
}

/**
 * Makes the protocol. `onReadFailure` hears of the first read of each opening of a pack that fails: its
 * files stopped answering, so parts of the map may stay blank.
 */
export function createPackProtocol(
  onReadFailure: (error: unknown, mountId: string) => void,
  join: TileJoiner['join'],
): PackProtocol {
  const counters = new Uint32Array(2);
  let packs: readonly OpenPack[] = [];
  const shelf = createTileShelf(SHELF_BYTES);
  let waiting: string[] = [];
  let underWay = 0;

  /** The bytes that one pack gives to a tile, and telling when it cannot. */
  async function bytesOf(
    { pack, layer, at }: TilePart<OpenPack>,
    signal?: AbortSignal,
  ): Promise<ArrayBuffer | null> {
    try {
      return (await pack.readers.get(layer.key)?.getZxy(...at, signal))?.data ?? null;
    } catch (error) {
      // A read that requests share can be aborted by another of them, so the name counts too.
      const isAborted =
        signal?.aborted === true || (error instanceof Error && error.name === 'AbortError');
      // One that was read ahead is told of when the map itself asks for the tile.
      if (signal !== undefined && packs.includes(pack) && !isAborted && !pack.hasFailed) {
        pack.hasFailed = true;
        onReadFailure(error, pack.mountId);
      }
      throw error;
    }
  }

  /** What a pack gives to a tile, and from how many zooms coarser; null where it has nothing. */
  async function heldOf(
    part: TilePart<OpenPack>,
    signal?: AbortSignal,
  ): Promise<{ readonly bytes: ArrayBuffer; readonly depth: number } | null> {
    const { pack, layer } = part;
    let { at, depth } = part;
    const isMixed = pack.hasMixedPhotos && layer.key === 'imagery';
    for (;;) {
      const bytes = await bytesOf({ ...part, at, depth }, signal);
      if (bytes !== null) return { bytes, depth };
      const [z, x, y] = at;
      if (!isMixed || z <= layer.minZoom) return null;
      at = [z - 1, x >> 1, y >> 1];
      depth += 1;
    }
  }

  /** One tile of the packs that are on the map now. */
  async function read(url: string, signal?: AbortSignal): Promise<TileBytes> {
    const [, on = '', key = '', ...numbers] = TILE_URL.exec(url) ?? [];
    const from = on === 'packs' ? packs.filter(({ isOverview }) => !isOverview) : packs;
    if (!isLayer(key) || !from.some((pack) => layerOf(pack.layers, key)))
      throw new DataError('pack.tile-unknown');
    const [z = 0, x = 0, y = 0] = numbers.map(Number);
    const [only] = from;
    if (from.length === 1 && only?.hasMixedPhotos === false) {
      const layer = layerOf(only.layers, key);
      if (layer === undefined) return null;
      return bytesOf({ pack: only, layer, at: [z, x, y], depth: 0, areas: null }, signal);
    }
    const parts = partsOf(from, key, [z, x, y]);
    const read = await Promise.all(parts.map((part) => heldOf(part, signal)));
    const held = parts.flatMap(({ areas }, i) => {
      const own = read[i] ?? null;
      if (own === null) return [];
      const { bytes, depth } = own;
      const place = [x % 2 ** depth, y % 2 ** depth] as const;
      return [{ bytes: new Uint8Array(bytes), depth, place, areas }];
    });
    const [first] = held;
    if (first === undefined) return null;
    if (first.depth === 0 && first.areas === null) return first.bytes.buffer;
    signal?.throwIfAborted();
    return join({ kind: KINDS[key], parts: held });
  }

  /** The tile as it is now; read again when the packs changed meanwhile, also after a read that failed. */
  async function current(url: string, signal: AbortSignal): Promise<TileBytes> {
    const from = packs;
    try {
      const kept = await shelf.take(url);
      const tile = kept === undefined ? await read(url, signal) : kept;
      if (from === packs || signal.aborted) return tile;
    } catch (error) {
      if (from === packs || signal.aborted) throw error;
    }
    return current(url, signal);
  }

  function readNext(): void {
    while (underWay < AHEAD_AT_ONCE) {
      const url = waiting.shift();
      if (url === undefined) return;
      underWay += 1;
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
    show(next) {
      forget();
      const before = packs;
      packs = next.map((pack) => {
        const open = packs.find((each) => each.opening === pack.opening);
        if (open !== undefined) return open;
        const left = new AbortController();
        const readers = pack.layers.map(({ key, path }) => {
          const source = new AppRangeSource(`${pack.mountId}/${path}`, counters, left.signal);
          return [key, new PMTiles(source, new SharedPromiseCache())] as const;
        });
        return { ...pack, readers: new Map(readers), left, hasFailed: false };
      });
      for (const pack of before) if (!packs.includes(pack)) pack.left.abort();
    },
    async load({ url, type }, { signal }) {
      const tile = await current(url, signal);
      if (tile !== null) return { data: tile };
      // An archive holds only tiles with something in them: a vector tile is then empty, and a
      // picture is none.
      return { data: type === 'image' ? null : new ArrayBuffer(0) };
    },
  };
}
