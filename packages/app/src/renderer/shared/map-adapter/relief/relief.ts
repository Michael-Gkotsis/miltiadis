/**
 * Whether the ground of the map is raised to its heights, and from which heights (M2 plan, T39, T42;
 * ADR-0073).
 *
 * @remarks
 * Owns: the wish for flat or raised ground, whether the pack on the map can be raised, the better heights
 * that lie over it with the `ground` protocol that serves them, and telling of a change.
 * Does not own: the style (`../style/build-style.ts`) or setting it (`redraw`), the tiles
 * (`ground-tiles.ts`), or the setting of how many times (`shared/config`).
 * Runs in: Electron renderer.
 */
import { addProtocol, removeProtocol, type GetResourceResponse } from 'maplibre-gl';
import { raisedOf, type Archive, type archivesOf } from '../frame-ground.ts';
import { tileAt, tileUrlOf, type PackProtocol } from '../pmtiles/protocol.ts';
import type { StyleGround } from '../style/build-style.ts';
import {
  createGroundTiles,
  deepestZoom,
  loadGroundTile,
  type GroundArchive,
  type GroundHeights,
} from './ground-tiles.ts';

/** The ground of the map, flat or in 3D. */
export interface Relief {
  /**
   * Raises the ground to its heights, times `times`; `null` lays it flat. It holds for every later pack;
   * one without heights stays flat.
   */
  set(times: number | null): void;
  /** How many times its height the ground is raised; null while it is flat. */
  get(): number | null;
  /** Shows buildings and trees on raised ground, or the bare ground; they are shown until this is called. */
  setObjects(isShown: boolean): void;
  /** Whether the pack on the map has buildings or trees that raised ground can show. */
  hasObjects(): boolean;
  /** Whether raised ground shows them now. */
  areObjectsShown(): boolean;
  /** Whether the pack on the map has heights to raise the ground to. */
  canRaise(): boolean;
  /**
   * Heights that lie over those of the pack on the map; `null` for none, as after another pack is opened.
   */
  setHeights(better: GroundHeights | null): void;
  /** Calls `listener` when an answer of this part may have changed; returns the stop. */
  onChange(listener: () => void): () => void;
}

/** What the adapter keeps to itself. */
export interface ReliefControl extends Relief {
  /** What the style is built with. */
  style(): {
    readonly relief: number | null;
    readonly ground: StyleGround | null;
    readonly hasObjects: boolean;
  };
  /** Whether ground that is raised, in this map or in a picture, shows measured buildings as bodies of their own. */
  hasBodies(): boolean;
  /** Another pack is about to be drawn: the better heights of the earlier one are of no use. */
  forgetHeights(): void;
  /** Other packs lie beside the shown one, so the tiles under the better heights changed. */
  renew(): void;
  /** Tells the listeners, once that pack is on the map. */
  tell(): void;
  destroy(): void;
}

/**
 * Makes the part; `archives` has the layers of the packs on the map, `redraw` puts the style of now on it, and
 * `rescale` only raises the raised ground of the map anew.
 */
export function createRelief(
  protocol: Pick<PackProtocol, 'load' | 'dress'>,
  archives: () => ReturnType<typeof archivesOf>,
  redraw: () => void,
  rescale: (times: number) => void,
): ReliefControl {
  const listeners = new Set<() => void>();
  let wanted: number | null = null;
  let isWanted = true;
  let ground: StyleGround | null = null;
  let tiles: ReturnType<typeof createGroundTiles> | null = null;
  let heights: GroundHeights | null = null;
  /** Names the source of each set of better heights, so that no tile of an earlier one is taken for it. */
  let count = 0;

  const archive = () => raisedOf(archives(), isWanted);
  const get = (): number | null => (archive() === undefined ? null : wanted);
  const forgetHeights = (): void => {
    ground = null;
    tiles = null;
    heights = null;
  };
  /** Makes the tiles of `better` over the archive of now, under the name `id`. */
  const lay = (
    better: GroundHeights,
    { key, minZoom, maxZoom, tileSizePx }: Archive,
    id: string,
  ): void => {
    // Better heights are written over the bare or measured ground, and woods stand on what comes of it.
    const isDressed = key === 'relief';
    const from = isDressed && archives().has('raised') ? 'raised' : 'elevation';
    const read: GroundArchive['read'] = async (z, x, y, abort) => {
      const url = tileAt(tileUrlOf(from), z, x, y);
      return (await protocol.load({ url, type: 'image' }, abort)).data;
    };
    const dress: GroundArchive['dress'] = (tile, at, signal) =>
      isDressed ? protocol.dress(tile, at, signal) : Promise.resolve(tile);
    const deepest = archives().get(from)?.maxZoom ?? maxZoom;
    tiles = createGroundTiles(
      { tileSizePx: tileSizePx ?? 512, minZoom, maxZoom: deepest, read, dress },
      better,
    );
    heights = better;
    ground = {
      id: `ground-${id}`,
      tileUrl: `ground://${id}/{z}/{x}/{y}`,
      maxZoom: deepestZoom(maxZoom, better),
    };
  };
  /** Lays `better` over the archive that the ground is raised from, as a new source. */
  const layOver = (better: GroundHeights): void => {
    const layer = archive();
    if (layer === undefined) {
      forgetHeights();
      return;
    }
    count += 1;
    lay(better, layer, String(count));
  };
  const hasObjects = (): boolean => archives().has('raised') || archives().has('objects');
  const tell = (): void => {
    for (const listener of listeners) listener();
  };
  // SAFETY: MapLibre's type has neither `null`, which it takes for a picture that does not exist, nor a
  // picture that is made here, which it takes as one that was read.
  addProtocol(
    'ground',
    async ({ url }, abort) =>
      ({ data: await loadGroundTile(tiles, url, abort) }) as GetResourceResponse<ArrayBuffer>,
  );

  return {
    get,
    forgetHeights,
    tell,
    renew() {
      const layer = archive();
      if (heights !== null && layer !== undefined) lay(heights, layer, String(count));
    },
    canRaise: () => archive() !== undefined,
    hasObjects,
    hasBodies: () => isWanted && archives().has('raised'),
    areObjectsShown: () => get() !== null && isWanted && hasObjects(),
    style: () => ({ relief: get(), ground, hasObjects: isWanted }),
    set(times) {
      if (times === wanted) return;
      const before = get();
      wanted = times;
      if (before !== null && times !== null) rescale(times);
      else redraw();
      tell();
    },
    setObjects(isShown) {
      if (isShown === isWanted) return;
      isWanted = isShown;
      // Better heights lie over one archive, and a measured surface is another than the ground.
      if (heights !== null) layOver(heights);
      if (get() !== null && hasObjects()) redraw();
      tell();
    },
    setHeights(better) {
      if (better !== null) layOver(better);
      else if (ground === null) return;
      else forgetHeights();
      if (get() !== null) redraw();
    },
    onChange(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    destroy() {
      listeners.clear();
      removeProtocol('ground');
    },
  };
}
