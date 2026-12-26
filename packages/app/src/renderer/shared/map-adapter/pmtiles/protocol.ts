/**
 * The `pmtiles://` protocol of the map: tiles of the archives of the packs that are on it
 * (M1 plan 2.5, 7.3; M16 plan T03, T04).
 *
 * @remarks
 * Owns: one `pmtiles` reader for each archive of each pack on the map and of the map sheets beside them, the one
 * tile URL of a layer and that of a sheet, the answer to each tile request, reading tiles ahead, and telling of
 * the first read of a pack that fails at each opening.
 * Does not own: registering with MapLibre (`../index.ts`), the reads (`app-range-source.ts`), which pack gives
 * which ground (`pack-ground.ts`), putting tiles together (`shared/worker-client`) or which packs are mounted
 * (main).
 * Runs in: Electron renderer, main thread: MapLibre's worker sends its tile requests here.
 *
 * A URL names a layer and never a pack, so however many packs lie on the map, it has one source for each
 * layer, and the limits on its tiles hold for all packs together. A tile that lies whole in one pack is the
 * bytes of its archive as they are; only one that an edge crosses is put together, and the ground of the map in
 * 3D where woods or measured buildings stand (`relief`).
 *
 * INVARIANT: every opening makes new readers with empty caches. A rebuilt pack can keep its mount id
 * (the id is of the decoded content) while its bytes lie elsewhere, so no header or directory of an
 * earlier opening may be read from a cache. A pack that stays on the map keeps its readers.
 * INVARIANT: a tile is of the packs that are on the map when it is given out: one that was read while they
 * changed is read again.
 * SECURITY: only an archive named at the last `show` or `showSheets` is read; any other URL fails.
 * A failed read is told only of a pack that is on the map: a request that was aborted says nothing,
 * and nor does a read of a pack that has since been replaced, whose mount may be closing.
 * A reader reads the first 16 KiB of its archive once, for header and root directory, and every
 * later tile costs one range for its bytes (and one for a leaf directory it has not seen), or none when
 * it was read ahead (`tile-shelf.ts`).
 */
import { DataError, InvariantError } from '@miltiadis/domain';
import { PMTiles, SharedPromiseCache } from 'pmtiles';
import type { AreaTile, RoofMesh, TileJoiner, TileJoinRequest } from '../../worker-client/index.ts';
import { tileSideM } from '../view.ts';
import { AppRangeSource } from './app-range-source.ts';
import { layerOf, partsOf, type GroundPack, type TileLayer, type TilePart } from './pack-ground.ts';
import { createTileShelf, type TileBytes } from './tile-shelf.ts';

/** A tile of heights: as an archive has it, or as it was put together. */
export type HeightTile = Exclude<TileBytes, null>;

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

/** The archive of a map sheet that lies beside a pack. */
export interface SheetFile {
  /** Stands for it in a tile URL: lower-case letters, digits and hyphens. */
  readonly key: string;
  readonly mountId: string;
  /** Its path in the mount. */
  readonly path: string;
  /** That of the pack that it lies beside. */
  readonly opening: object;
}

export interface PackProtocol {
  /**
   * Reads the archives of `packs` from now on, and no other. Where two share ground, the earlier one
   * counts.
   */
  show(packs: readonly TilePack[]): void;
  /** Reads these map sheets as well, each from its own mount, and those of the call before no more. */
  showSheets(sheets: readonly SheetFile[]): void;
  /** Woods on the tile `at` of heights of the ground, and no building that `roofs` gives. */
  readonly dress: (
    heights: HeightTile,
    at: TilePart['at'],
    signal: AbortSignal,
  ) => Promise<HeightTile>;
  /** The bodies of the buildings of the tile `at`, no coarser than the outlines, whose heights a survey measured. */
  readonly roofs: (at: TilePart['at'], signal: AbortSignal) => Promise<RoofMesh | null>;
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
const SHEET_URL = /^pmtiles:\/\/sheet\/([a-z\d-]+)\/(\d+)\/(\d+)\/(\d+)$/;
const KINDS = {
  basemap: 'features',
  contours: 'features',
  elevation: 'heights',
  imagery: 'photo',
  objects: 'features',
  raised: 'heights',
  relief: 'heights',
} as const satisfies Record<TileLayer, string>;
/** Whether a tile deeper than its archive goes is made from a coarser one. */
const isMade = (key: TileLayer): boolean => KINDS[key] === 'heights';
const isLayer = (key: string): key is keyof typeof KINDS => Object.hasOwn(KINDS, key);

/**
 * From this zoom on tiles of the ground are without the measured buildings that `roofs` gives, which are bodies of
 * their own there. `relief/roof-tiles.ts` draws them on such tiles only.
 */
export const CLEARED_ZOOM = 13;
/** The outlines of buildings are read from this zoom on, where they are not yet simplified much. */
const OUTLINES_ZOOM = CLEARED_ZOOM + 1;

/** The tile URL template of a layer, for a source of the style. */
export const tileUrlOf = (key: TileLayer): string => `pmtiles://map/${key}/{z}/{x}/{y}`;

/** The same without an overview: for reading what lies on the ground, such as its roads. */
export const packTileUrlOf = (key: TileLayer): string => `pmtiles://packs/${key}/{z}/{x}/{y}`;

/** The tile URL template of a map sheet. */
export const sheetTileUrlOf = (key: string): string => `pmtiles://sheet/${key}/{z}/{x}/{y}`;

/** The URL of one tile of a template. */
export const tileAt = (template: string, z: number, x: number, y: number): string =>
  template.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y));

/** Gives back the memory of a picture that the worker has a copy of. */
const free = (tile: TileBytes): void => {
  if (tile !== null && !(tile instanceof ArrayBuffer)) tile.close();
};

/** A pack on the map with the readers of its archives, by the key of the layer. */
interface OpenPack extends TilePack {
  readonly readers: ReadonlyMap<string, PMTiles>;
  /** Aborted when the pack leaves the map, so that no read asks for a mount that is being closed. */
  readonly left: AbortController;
  hasFailed: boolean;
}

/** What a pack gives to a tile, ready to be put together. */
interface HeldPart {
  readonly pack: OpenPack;
  readonly part: TileJoinRequest['parts'][number] & { readonly bytes: Uint8Array<ArrayBuffer> };
}

/** A map sheet on the map; its reader ends with the sheet as that of a pack ends with the pack. */
interface OpenSheet extends SheetFile {
  readonly reader: PMTiles;
  readonly left: AbortController;
  hasFailed: boolean;
}

/**
 * Makes the protocol. `onReadFailure` hears of the first read of each opening of a pack that fails: its
 * files stopped answering, so parts of the map may stay blank.
 */
export function createPackProtocol(
  onReadFailure: (error: unknown, mountId: string) => void,
  { join, ground, roofs }: Pick<TileJoiner, 'join' | 'ground' | 'roofs'>,
): PackProtocol {
  const counters = new Uint32Array(2);
  let packs: readonly OpenPack[] = [];
  let sheets = new Map<string, OpenSheet>();
  const shelf = createTileShelf(SHELF_BYTES);
  let waiting: string[] = [];
  let underWay = 0;

  const readerOf = (mountId: string, path: string, left: AbortController): PMTiles =>
    new PMTiles(
      new AppRangeSource(`${mountId}/${path}`, counters, left.signal),
      new SharedPromiseCache(),
    );

  // A read that requests share can be aborted by another of them, so the name counts too.
  const isAborted = (error: unknown, signal: AbortSignal): boolean =>
    signal.aborted || (error instanceof Error && error.name === 'AbortError');

  /** One tile of a map sheet; null where it has none. */
  async function sheetTile(
    key: string,
    at: readonly string[],
    signal: AbortSignal,
  ): Promise<TileBytes> {
    const sheet = sheets.get(key);
    if (sheet === undefined) throw new DataError('pack.tile-unknown');
    const [z, x, y] = at.map(Number);
    try {
      return (await sheet.reader.getZxy(z ?? 0, x ?? 0, y ?? 0, signal))?.data ?? null;
    } catch (error) {
      // A sheet that was taken away meanwhile is no failure.
      if (sheets.get(key) === sheet && !isAborted(error, signal) && !sheet.hasFailed) {
        sheet.hasFailed = true;
        onReadFailure(error, sheet.mountId);
      }
      throw error;
    }
  }

  /** Tells, once for each opening, that the files of `pack` do not answer or are damaged. */
  function tell(pack: OpenPack, error: unknown): void {
    if (!packs.includes(pack) || pack.hasFailed) return;
    pack.hasFailed = true;
    onReadFailure(error, pack.mountId);
  }

  /** Tells of the pack of a tile that the worker could not make. Of several packs none is known to be at fault. */
  function blame(from: readonly OpenPack[], error: DataError): void {
    const [only] = from;
    if (from.length === 1 && only !== undefined) tell(only, error);
  }

  /** The bytes that one pack gives to a tile, and telling when it cannot. */
  async function bytesOf(
    { pack, layer, at }: TilePart<OpenPack>,
    signal?: AbortSignal,
  ): Promise<ArrayBuffer | null> {
    try {
      return (await pack.readers.get(layer.key)?.getZxy(...at, signal))?.data ?? null;
    } catch (error) {
      // One that was read ahead is told of when the map itself asks for the tile.
      if (signal === undefined || isAborted(error, signal)) throw error;
      tell(pack, error);
      throw error;
    }
  }

  /**
   * One tile from `parts`. A damaged part takes only its own ground off the map: it is looked for once the whole
   * failed, its pack is told of, and the others are put together without it.
   */
  async function joined(kind: TileJoinRequest['kind'], parts: readonly HeldPart[]) {
    try {
      return await join({ kind, parts: parts.map(({ part }) => part) });
    } catch (error) {
      // Anything else says nothing about the tiles: the worker ended, or is being closed.
      if (!(error instanceof DataError)) throw error;
      const whole: HeldPart['part'][] = [];
      for (const { pack, part } of parts) {
        try {
          await join({ kind, parts: [part] });
          whole.push(part);
        } catch (fault) {
          if (!(fault instanceof DataError)) throw fault;
          tell(pack, fault);
        }
      }
      if (whole.length === 0 || whole.length === parts.length) throw error;
      return join({ kind, parts: whole });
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

  /** The tile `at` of a layer of the packs `from`, also deeper than their archives go. */
  async function tileOf(
    from: readonly OpenPack[],
    key: TileLayer,
    at: TilePart['at'],
    signal?: AbortSignal,
  ): Promise<TileBytes> {
    const [z, x, y] = at;
    const [only] = from;
    if (from.length === 1 && only?.hasMixedPhotos === false) {
      const layer = layerOf(only.layers, key);
      if (layer === undefined) return null;
      if (z <= layer.maxZoom || !isMade(key)) {
        return bytesOf({ pack: only, layer, at, depth: 0, areas: null }, signal);
      }
    }
    const parts = partsOf(from, key, at);
    const read = await Promise.all(parts.map((part) => heldOf(part, signal)));
    const held = parts.flatMap(({ pack, areas }, i): HeldPart[] => {
      const own = read[i] ?? null;
      if (own === null) return [];
      const { bytes, depth } = own;
      const place = [x % 2 ** depth, y % 2 ** depth] as const;
      return [{ pack, part: { bytes: new Uint8Array(bytes), depth, place, areas } }];
    });
    const first = held[0]?.part;
    if (first === undefined) return null;
    if (first.depth === 0 && first.areas === null) return first.bytes.buffer;
    signal?.throwIfAborted();
    return joined(KINDS[key], held);
  }

  /** Null for a tile that cannot be read, whose pack was told of: what lies under it is drawn without it. */
  async function orNone(tile: Promise<TileBytes>, signal?: AbortSignal): Promise<TileBytes> {
    try {
      return await tile;
    } catch (error) {
      // A worker that ended says nothing about the tile.
      const isOfTile = !(error instanceof InvariantError) && !(signal && isAborted(error, signal));
      if (isOfTile) return null;
      throw error;
    }
  }

  /** The tiles of a layer of features that lie in the tile `at`, from the zoom `first` on; none for one that fails. */
  async function featuresIn(
    from: readonly OpenPack[],
    key: 'basemap' | 'objects',
    [z, x, y]: TilePart['at'],
    first: number,
    signal?: AbortSignal,
  ): Promise<AreaTile[]> {
    const deepest = Math.max(
      ...from.map(({ layers }) => layerOf(layers, key)?.maxZoom ?? -Infinity),
    );
    if (z < first - 1 || deepest === -Infinity) return [];
    // One zoom further out, a tile is made of the four in it.
    const inside = z < first ? [0, 1] : [0];
    const depth = Math.max(0, z - deepest);
    const times = z < first ? 0.5 : 2 ** depth;
    const tiles = inside.flatMap((down) =>
      inside.map(async (right): Promise<AreaTile[]> => {
        const at =
          z < first
            ? ([z + 1, 2 * x + right, 2 * y + down] as const)
            : ([z - depth, x >> depth, y >> depth] as const);
        const bytes = await orNone(tileOf(from, key, at, signal), signal);
        if (!(bytes instanceof ArrayBuffer)) return [];
        const place = z < first ? [-right / 2, -down / 2] : [x % times, y % times];
        return [{ bytes: new Uint8Array(bytes), times, from: [place[0] ?? 0, place[1] ?? 0] }];
      }),
    );
    return (await Promise.all(tiles)).flat();
  }

  const isMeasured = ({ layers }: OpenPack): boolean => layers.some(({ key }) => key === 'surface');

  /**
   * `heights` of the tile `at`, with woods and without the buildings that are bodies. What cannot be read is left out,
   * and the ground stays.
   */
  async function dressed(
    from: readonly OpenPack[],
    heights: HeightTile,
    at: TilePart['at'],
    signal?: AbortSignal,
  ): Promise<HeightTile> {
    const blocks = from.flatMap(({ layers }) => layerOf(layers, 'objects') ?? []);
    const firstZoom = Math.min(...blocks.map(({ minZoom }) => minZoom));
    const objects = await featuresIn(from, 'objects', at, firstZoom, signal);
    const hasBodies = at[0] >= CLEARED_ZOOM && from.some(isMeasured);
    const read = hasBodies ? await featuresIn(from, 'basemap', at, OUTLINES_ZOOM, signal) : [];
    const bare =
      read.length === 0 ? null : await orNone(tileOf(from, 'elevation', at, signal), signal);
    const outlines = bare === null ? [] : read;
    // When the worker cannot make it whole, it may be the fault of the woods or of the outlines.
    const whole = { bare, outlines, objects };
    const parted = [
      { ...whole, objects: [] },
      { bare: null, outlines: [], objects },
    ];
    const tries =
      outlines.length > 0 && objects.length > 0
        ? [whole, ...parted]
        : outlines.length + objects.length > 0
          ? [whole]
          : [];
    try {
      for (const parts of tries) {
        signal?.throwIfAborted();
        try {
          const tile = await ground({ heights, ...parts, sideM: tileSideM(at) });
          free(heights);
          return tile;
        } catch (error) {
          if (!(error instanceof DataError)) throw error;
          blame(from, error);
        }
      }
      return heights;
    } finally {
      free(bare);
    }
  }

  /** One tile of the packs that are on the map now. */
  async function read(url: string, signal?: AbortSignal): Promise<TileBytes> {
    const [, on = '', key = '', ...numbers] = TILE_URL.exec(url) ?? [];
    const from = on === 'packs' ? packs.filter(({ isOverview }) => !isOverview) : packs;
    if (!isLayer(key) || !from.some((pack) => layerOf(pack.layers, key)))
      throw new DataError('pack.tile-unknown');
    const [z = 0, x = 0, y = 0] = numbers.map(Number);
    if (key !== 'relief') return tileOf(from, key, [z, x, y], signal);
    const heights = await tileOf(from, 'raised', [z, x, y], signal);
    return heights && dressed(from, heights, [z, x, y], signal);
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
        const readers = pack.layers.map(
          ({ key, path }) => [key, readerOf(pack.mountId, path, left)] as const,
        );
        return { ...pack, readers: new Map(readers), left, hasFailed: false };
      });
      for (const pack of before) if (!packs.includes(pack)) pack.left.abort();
    },
    showSheets(next) {
      const before = sheets;
      sheets = new Map(
        next.map((sheet) => {
          const open = before.get(sheet.key);
          if (open?.opening === sheet.opening) return [sheet.key, open];
          const left = new AbortController();
          const reader = readerOf(sheet.mountId, sheet.path, left);
          return [sheet.key, { ...sheet, reader, left, hasFailed: false }];
        }),
      );
      for (const [key, sheet] of before) if (sheets.get(key) !== sheet) sheet.left.abort();
    },
    dress: (heights, at, signal) => dressed(packs, heights, at, signal),
    async roofs([z, x, y], signal) {
      const from = packs.filter(({ isOverview }) => !isOverview);
      const deepest = Math.max(
        ...from.map(({ layers }) => layers.find(({ key }) => key === 'surface')?.maxZoom ?? 0),
      );
      if (deepest === 0) return null;
      const outlines = await featuresIn(from, 'basemap', [z, x, y], OUTLINES_ZOOM, signal);
      if (outlines.length === 0) return null;
      const depth = Math.max(0, z - deepest);
      const [times, at] = [2 ** depth, [z - depth, x >> depth, y >> depth] as const];
      const [surface, bare] = await Promise.all([
        tileOf(from, 'raised', at, signal),
        tileOf(from, 'elevation', at, signal),
      ]);
      const place = [x % times, y % times] as const;
      const sideM = tileSideM([z, x, y]);
      try {
        signal.throwIfAborted();
        if (surface === null || bare === null) return null;
        return await roofs({ surface, bare, outlines, times, from: place, sideM });
      } catch (error) {
        if (error instanceof DataError) blame(from, error);
        throw error;
      } finally {
        free(surface);
        free(bare);
      }
    },
    async load({ url, type }, { signal }) {
      const [, sheet = '', ...at] = SHEET_URL.exec(url) ?? [];
      const tile = await (sheet === '' ? current(url, signal) : sheetTile(sheet, at, signal));
      if (tile !== null) return { data: tile };
      // An archive holds only tiles with something in them: a vector tile is then empty, and a
      // picture is none.
      return { data: type === 'image' ? null : new ArrayBuffer(0) };
    },
  };
}
