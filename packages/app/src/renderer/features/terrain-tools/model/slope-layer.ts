/**
 * Slopes on the map: the tiles in view, for as long as the layer is on (M2 plan 8).
 *
 * @remarks
 * Owns: whether the layer is on, following the view and the open pack, and the tiles on the map.
 * Does not own: which tiles (`slope-tiles.ts`) or the switch (`../ui/slope-switch.tsx`).
 * Runs in: Electron renderer.
 */
import type { TerrainPatch } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { newestOnly } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { slopeLooks } from '../lib/looks.ts';
import { boxInView, type GridBox } from '../lib/places.ts';
import { slopeViewOf, TILE_CELLS, WIDE_CELLS, withMargin } from './slope-tiles.ts';

export interface SlopeState {
  readonly isOn: boolean;
  /** Side of the cells that the drawn slopes were measured over; null while none are drawn. */
  readonly cellMm: number | null;
}

export interface SlopeLayer {
  readonly store: StoreApi<SlopeState>;
  readonly setOn: (isOn: boolean) => void;
  /** Resolves once the slopes of the view as it is now are on the map. */
  readonly settled: () => Promise<void>;
}

type Wants = Pick<TerrainClient, 'store' | 'slopeTiles'>;
type Shows = Pick<MapAdapter, 'analysis' | 'camera' | 'onMoveEnd'>;

const layers = new WeakMap<Shows, SlopeLayer>();

/** The levels of the added heights that lie in `box`. */
function levelsIn(patches: readonly TerrainPatch[], cellMm: number, box: GridBox): number[] {
  return patches.flatMap(({ footprint: { col0, row0, cols, rows }, layers }) =>
    col0 * cellMm < box.east &&
    row0 * cellMm < box.north &&
    (col0 + cols) * cellMm > box.west &&
    (row0 + rows) * cellMm > box.south
      ? layers.map(({ nativeLevel }) => nativeLevel)
      : [],
  );
}

function create(map: Shows, terrain: Wants): SlopeLayer {
  const store = createStore<SlopeState>()(() => ({ isOn: false, cellMm: null }));
  /** The bands of each tile on the map, and which neighbours it was drawn with. */
  const drawn = new Map<string, { readonly data: Uint8Array; neighbours: string }>();
  const clear = (kept: ReadonlySet<string> = new Set()): void => {
    for (const id of drawn.keys()) {
      if (kept.has(id)) continue;
      drawn.delete(id);
      map.analysis.remove(id);
    }
  };
  map.analysis.setStyle('classes', { looks: slopeLooks });

  const update = newestOnly(async () => {
    const state = terrain.store.getState();
    const layer =
      state.status === 'ready'
        ? state.manifest.analysisGrid?.layers.find(({ key }) => key === 'elevation')
        : undefined;
    if (!store.getState().isOn || state.status !== 'ready' || layer === undefined) {
      clear();
      store.setState({ cellMm: null });
      return;
    }
    const { frame, manifest, patches } = state;
    const view = map.camera.view();
    const box = boxInView(frame, view);
    if (box === null) return;
    const { cellMm: finest = 1000, levelCount = 1 } = manifest.analysisGrid?.frame ?? {};
    const { cellMm, tiles } = slopeViewOf(box, view.metresPerPixel, {
      cellMm: finest,
      levelCount,
      nativeLevel: Math.min(layer.nativeLevel, ...levelsIn(patches, finest, box)),
    });
    const idOf = ({ level, col, row }: (typeof tiles)[number]): string =>
      ['slope', manifest.contentHash, level, col, row].join('/');
    const missing = tiles.filter((tile) => !drawn.has(idOf(tile)));
    const made = await terrain.slopeTiles(missing);
    // Switched off meanwhile, or another pack: the next run, which is waiting, clears the map.
    if (!made.ok || terrain.store.getState() !== state || !store.getState().isOn) return;
    for (const [i, tile] of missing.entries()) {
      const data = made.value[i];
      if (data !== undefined) drawn.set(idOf(tile), { data, neighbours: 'none yet' });
    }
    for (const tile of tiles) {
      const held = drawn.get(idOf(tile));
      if (held === undefined) continue;
      const { level, col, row } = tile;
      const near: string[] = [];
      const data = withMargin((dCol, dRow) => {
        const id = idOf({ level, col: col + dCol, row: row + dRow });
        const found = drawn.get(id);
        if (found !== undefined) near.push(id);
        return found?.data;
      });
      const neighbours = near.join(' ');
      if (neighbours === held.neighbours) continue;
      held.neighbours = neighbours;
      map.analysis.upsert({
        id: idOf(tile),
        order: 0,
        kind: 'classes',
        frame,
        cellMm,
        data,
        margin: 1,
        originCol: col * TILE_CELLS - 1,
        originRow: row * TILE_CELLS - 1,
        cols: WIDE_CELLS,
        rows: WIDE_CELLS,
      });
    }
    clear(new Set(tiles.map(idOf)));
    store.setState({ cellMm });
  });
  const follow = (): void => {
    if (store.getState().isOn) update(undefined);
  };
  map.onMoveEnd(follow);
  terrain.store.subscribe(({ status }) => {
    // Tiles of the pack before must not lie on the next one.
    if (status !== 'ready') clear();
    follow();
  });
  return {
    store,
    settled: update.idle,
    setOn(isOn) {
      store.setState({ isOn });
      update(undefined);
    },
  };
}

/** The one slope layer of `map`. */
export function slopeLayerOf(map: Shows, terrain: Wants): SlopeLayer {
  let found = layers.get(map);
  if (found === undefined) {
    found = create(map, terrain);
    layers.set(map, found);
  }
  return found;
}
