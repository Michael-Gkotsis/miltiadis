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
import type { PackProtocol } from '../pmtiles/protocol.ts';
import type { BasePack, StyleGround } from '../style/build-style.ts';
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
  /** Whether the pack on the map has heights to raise the ground to. */
  canRaise(): boolean;
  /**
   * Heights that lie over those of the pack on the map; `null` for none, as after another pack is opened.
   */
  setHeights(better: GroundHeights | null): void;
  /** Calls `listener` when an answer of `get` or `canRaise` may have changed; returns the stop. */
  onChange(listener: () => void): () => void;
}

/** What the adapter keeps to itself. */
export interface ReliefControl extends Relief {
  /** What the style is built with. */
  style(): { readonly relief: number | null; readonly ground: StyleGround | null };
  /** Another pack is about to be drawn: the better heights of the earlier one are of no use. */
  forgetHeights(): void;
  /** Tells the listeners, once that pack is on the map. */
  tell(): void;
  destroy(): void;
}

/**
 * Makes the part; `redraw` puts the style of now on the map, and `rescale` only raises the raised ground of
 * the map anew.
 */
export function createRelief(
  protocol: Pick<PackProtocol, 'load' | 'tileUrl'>,
  shown: () => BasePack | null,
  redraw: () => void,
  rescale: (times: number) => void,
): ReliefControl {
  const listeners = new Set<() => void>();
  let wanted: number | null = null;
  let ground: StyleGround | null = null;
  let tiles: ReturnType<typeof createGroundTiles> | null = null;
  /** Names the source of each set of better heights, so that no tile of an earlier one is taken for it. */
  let count = 0;

  const archive = () => shown()?.manifest.layers.find(({ key }) => key === 'elevation');
  const get = (): number | null => (archive() === undefined ? null : wanted);
  const forgetHeights = (): void => {
    ground = null;
    tiles = null;
  };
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
    canRaise: () => archive() !== undefined,
    style: () => ({ relief: get(), ground }),
    set(times) {
      if (times === wanted) return;
      const before = get();
      wanted = times;
      if (before !== null && times !== null) rescale(times);
      else redraw();
      tell();
    },
    setHeights(better) {
      const layer = archive();
      const pack = shown();
      if (better === null || pack === null || layer === undefined) {
        if (ground === null) return;
        forgetHeights();
      } else {
        const { path, minZoom, maxZoom, tileSizePx } = layer;
        const url = protocol.tileUrl(pack.mountId, path);
        const read: GroundArchive['read'] = async (z, x, y, abort) => {
          const at = url
            .replace('{z}', String(z))
            .replace('{x}', String(x))
            .replace('{y}', String(y));
          return (await protocol.load({ url: at, type: 'image' }, abort)).data;
        };
        tiles = createGroundTiles(
          { tileSizePx: tileSizePx ?? 512, minZoom, maxZoom, read },
          better,
        );
        count += 1;
        ground = {
          id: `ground-${String(count)}`,
          tileUrl: `ground://${String(count)}/{z}/{x}/{y}`,
          maxZoom: deepestZoom(maxZoom, better),
        };
      }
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
