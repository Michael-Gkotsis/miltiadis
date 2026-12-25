/**
 * Detail follows the screen (shared decisions 2.17; M2 plan 1.6, T30): what the map keeps of the tiles that
 * left the screen, what is read before it comes into view, and what is given back when nobody looks.
 *
 * @remarks
 * Owns: the limit on kept tiles, reading some of them again (`renewTiles`), keeping the coarse ones that fill in for a tile that is still loading,
 * when the margin is read, and giving memory back while the window is hidden.
 * Does not own: which tiles lie in the margin (`pmtiles/read-ahead.ts`), their bytes
 * (`pmtiles/tile-shelf.ts`) or the tiles on the screen, which are MapLibre's.
 * Runs in: Electron renderer.
 *
 * MapLibre keeps the tiles that left the view, the last ones to leave longest, and offers no call for what
 * is done here with them. So this file alone uses `TileManager._outOfViewCache`, `_inViewTiles` and
 * `_reloadTile`, which its types declare; a
 * new version of MapLibre is held to that by the type check and by the test beside this file.
 */
import { MercatorCoordinate, type Map as MapLibreMap } from 'maplibre-gl';
import { meets } from '@miltiadis/domain/tiles';
import type { Archive } from './frame-ground.ts';
import { tilesAhead, type TileAt, type WorldBox } from './pmtiles/read-ahead.ts';

/**
 * The tiles out of view that each source keeps. MapLibre's own number is five screens, so it grew with the
 * window: 60 in one of 1440 by 900 pixels, 270 in one of 3840 by 2160.
 */
export const MOST_KEPT_TILES = 64;
/** Of these, the ones coarser than the view that are given up last. */
const COARSE_KEPT = 8;
/** Between two looks at a view that is moving, milliseconds. */
const LOOK_MS = 120;
/** How long the window is hidden before its tiles are given back. */
const HIDDEN_MS = 20_000;

/** The kept tiles of a source, as `TileCache` of MapLibre has them. */
export interface KeptTiles<T> {
  order: string[];
  getByKey(key: string): T | null;
}

/**
 * Moves the coarser tiles of `kept` behind those that will be given up first. A coarse tile covers a wide
 * piece of ground, so while it is there no ground is blank, and only a few are needed.
 */
export function keepCoarse(
  kept: KeptTiles<{ readonly tileID: { readonly overscaledZ: number } }>,
  zoom: number,
): void {
  const isCoarse = (key: string): boolean =>
    (kept.getByKey(key)?.tileID.overscaledZ ?? zoom) <= zoom - 2;
  const coarse = kept.order.filter(isCoarse).slice(-COARSE_KEPT);
  if (coarse.length === 0) return;
  const last = new Set(coarse);
  kept.order = [...kept.order.filter((key) => !last.has(key)), ...coarse];
}

/** A layer of the packs on the map: the name of its source, and the address of a tile. */
export interface AheadSource {
  readonly layer: Archive;
  readonly tileUrl: (z: number, x: number, y: number) => string;
}

export interface TileMemory {
  /** Another pack, or none, is on the map: its archives and the ground that they cover. */
  readonly show: (sources: readonly AheadSource[], ground: WorldBox) => void;
  readonly destroy: () => void;
}

/**
 * Reads the tiles of the source `id` that meet `boxes` again; what is on the screen stays until the new ones
 * are there. Kept tiles there are given up.
 */
export function renewTiles(map: MapLibreMap, id: string, boxes: readonly WorldBox[]): void {
  const manager = map.style.tileManagers[id];
  if (manager === undefined) return;
  const isIn = ({ z, x, y }: TileAt): boolean => {
    const n = 2 ** z;
    const tile = { west: x / n, north: y / n, east: (x + 1) / n, south: (y + 1) / n };
    return boxes.some((box) => meets(box, tile));
  };
  manager._outOfViewCache.filter(({ tileID }) => !isIn(tileID.canonical));
  const { _inViewTiles: inView } = manager;
  for (const key of inView.getAllIds()) {
    const tile = inView.getTileById(key);
    if (tile !== undefined && isIn(tile.tileID.canonical)) void manager._reloadTile(key, 'expired');
  }
}

/** What the adapter gives. */
export interface TileMemoryDeps {
  readonly map: MapLibreMap;
  /** Reads tiles before they are asked for, in this order; those of an earlier call that wait are left. */
  readonly ahead: (urls: readonly string[]) => void;
  /** Gives up the bytes that were read. */
  readonly forget: () => void;
}

/** The view, in the square of the world. */
function worldBox(map: MapLibreMap): WorldBox {
  const bounds = map.getBounds();
  const { x: west, y: north } = MercatorCoordinate.fromLngLat(bounds.getNorthWest());
  const { x: east, y: south } = MercatorCoordinate.fromLngLat(bounds.getSouthEast());
  return { west, north, east, south };
}

/** Watches the view of `map`. */
export function createTileMemory({ map, ahead, forget }: TileMemoryDeps): TileMemory {
  let sources: readonly AheadSource[] = [];
  let ground: WorldBox = { west: 0, north: 0, east: 0, south: 0 };
  let last = { ms: -Infinity, x: 0, y: 0, zoom: 0 };
  let hiding: ReturnType<typeof setTimeout> | undefined;

  const look = (isMoving: boolean): void => {
    if (sources.length === 0) return;
    const view = worldBox(map);
    const at = {
      ...{ ms: performance.now(), zoom: map.getZoom() },
      ...{ x: view.west + view.east, y: view.north + view.south },
    };
    const seconds = (at.ms - last.ms) / 1000;
    // After a pause the place before says nothing about the speed.
    const speed = (now: number, before: number): number =>
      isMoving && seconds < 1 ? (now - before) / 2 / seconds : 0;
    const zooming = Math.sign(speed(at.zoom, last.zoom));
    // A zoom moves the edges, not the view.
    const perSecond =
      zooming === 0 ? { x: speed(at.x, last.x), y: speed(at.y, last.y) } : { x: 0, y: 0 };
    // The other levels that a zoom brings: the next one of a zoom under way, else both.
    const steps = isMoving ? [zooming].filter((step) => step !== 0) : [1, -1];
    last = at;
    const urls = sources.flatMap(({ layer, tileUrl }) => {
      const manager = map.style.tileManagers[layer.key];
      if (manager?.used !== true) return [];
      const { _source: source, _outOfViewCache: kept } = manager;
      // As MapLibre chooses the level of a source.
      const exact = at.zoom + Math.log2(512 / source.tileSize);
      const ideal = source.roundZoom === true ? Math.round(exact) : Math.floor(exact);
      keepCoarse(kept, Math.min(layer.maxZoom, ideal));
      const tilesOf = (step: number) => {
        const zoom = ideal + step;
        const isWithView = step !== 0;
        // Beyond its finest level an archive shows that one, which is asked for without a step.
        if (zoom < layer.minZoom || (isWithView && zoom > layer.maxZoom)) return [];
        const level = Math.min(layer.maxZoom, zoom);
        return tilesAhead({ view, perSecond, zoom: level, ground, isWithView });
      };
      const nameOf = (tile: TileAt): string =>
        `${String(tile.z)}/${String(tile.x)}/${String(tile.y)}`;
      const has = new Set<string>();
      for (const key of kept.order) {
        has.add(nameOf(kept.getByKey(key).tileID.canonical));
      }
      return [0, ...steps]
        .flatMap(tilesOf)
        .filter((tile) => !has.has(nameOf(tile)))
        .map(({ z, x, y }, i) => ({ url: tileUrl(z, x, y), i }));
    });
    // The nearest of every archive before the second nearest of any.
    ahead(urls.sort((a, b) => a.i - b.i).map(({ url }) => url));
  };

  const onMove = (): void => {
    if (performance.now() - last.ms >= LOOK_MS) look(true);
  };
  const onIdle = (): void => {
    look(false);
  };
  const giveBack = (): void => {
    forget();
    // The next movement gives a cache its size again.
    for (const manager of Object.values(map.style.tileManagers)) {
      manager._outOfViewCache.setMaxSize(0);
    }
  };
  const onVisibility = (): void => {
    clearTimeout(hiding);
    if (document.visibilityState === 'hidden') hiding = setTimeout(giveBack, HIDDEN_MS);
  };
  map.on('move', onMove);
  map.on('idle', onIdle);
  document.addEventListener('visibilitychange', onVisibility);

  return {
    show(shown, covered) {
      sources = shown;
      ground = covered;
    },
    destroy() {
      clearTimeout(hiding);
      map.off('move', onMove);
      map.off('idle', onIdle);
      document.removeEventListener('visibilitychange', onVisibility);
    },
  };
}
