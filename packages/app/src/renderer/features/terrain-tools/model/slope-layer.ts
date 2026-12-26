/**
 * Slopes on the map: the tiles in view, for as long as the layer is on or a video shows it (M2 plan 8, T105).
 *
 * @remarks
 * Owns: whether the layer is on, following the view and the open pack or holding the views of a video or a
 * picture, and the tiles on the map.
 * Does not own: which tiles (`slope-tiles.ts`), the switch (`../ui/slope-switch.tsx`) or how much of the
 * slopes a moment of a video shows (`things-on-map.ts`).
 * Runs in: Electron renderer.
 */
import type { PackFrame, TerrainPatch } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { newestOnly } from '@/shared/lib/index.ts';
import type { MapAdapter, ViewState } from '@/shared/map-adapter/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { slopeLooks } from '../lib/looks.ts';
import { boxInView, type GridBox } from '../lib/places.ts';
import { slopeViewOf, TILE_CELLS, WIDE_CELLS, withMargin } from './slope-tiles.ts';

export interface SlopeState {
  readonly isOn: boolean;
  /** Side of the cells that the drawn slopes were measured over; null while none are drawn. */
  readonly cellMm: number | null;
}

/** The slopes of some views, held on the map. */
export interface HeldSlopes {
  /**
   * Resolves once all of them are there.
   *
   * @throws When they could not be worked out, so that no file is saved without them.
   */
  readonly ready: () => Promise<void>;
  /** From now on the slopes follow the window again. */
  readonly release: () => void;
}

export interface SlopeLayer {
  readonly store: StoreApi<SlopeState>;
  readonly setOn: (isOn: boolean) => void;
  /** Whether the video on the map has a step of the slopes: they are then there, whatever the switch says. */
  readonly setInVideo: (isInVideo: boolean) => void;
  /**
   * Keeps the ground of all `views` on the map in place of what the window sees, all of it in cells of one
   * size, so that no place changes its class while a video moves. `views` is asked only when slopes are shown.
   */
  readonly hold: (views: () => readonly ViewState[]) => HeldSlopes;
  /** Resolves once the slopes of the view as it is now are on the map. */
  readonly settled: () => Promise<void>;
}

type Wants = Pick<TerrainClient, 'store' | 'slopeTiles'>;
type Shows = Pick<MapAdapter, 'analysis' | 'camera' | 'onMoveEnd'>;

/** What the raster ids of the slopes begin with. */
const SLOPES = 'slope';
export const isRasterOfSlopes = (rasterId: string): boolean => rasterId.startsWith(`${SLOPES}/`);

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

interface Ground {
  readonly box: GridBox;
  readonly metresPerPixel: number;
}

/**
 * A held view takes the ground as flat; from a height, low ground at its edge is seen from further out. This
 * share of what a tilted view sees is added on every side.
 */
const HELD_MARGIN = 0.15;

function widened({ west, south, east, north }: GridBox): GridBox {
  const by = HELD_MARGIN * Math.max(east - west, north - south);
  return { west: west - by, south: south - by, east: east + by, north: north + by };
}

/** The ground of all `views`, and the finest of their scales; null when they show nothing of the grid. */
function groundOf(frame: PackFrame, views: readonly ViewState[], isHeld: boolean): Ground | null {
  const seen = views.flatMap((view) => {
    const box = boxInView(frame, view);
    return box === null
      ? []
      : [
          {
            box: isHeld && view.pitchDeg > 0 ? widened(box) : box,
            metresPerPixel: view.metresPerPixel,
          },
        ];
  });
  if (seen.length === 0) return null;
  const boxes = seen.map(({ box }) => box);
  return {
    box: {
      west: Math.min(...boxes.map(({ west }) => west)),
      south: Math.min(...boxes.map(({ south }) => south)),
      east: Math.max(...boxes.map(({ east }) => east)),
      north: Math.max(...boxes.map(({ north }) => north)),
    },
    metresPerPixel: Math.min(...seen.map(({ metresPerPixel }) => metresPerPixel)),
  };
}

function create(map: Shows, terrain: Wants): SlopeLayer {
  const store = createStore<SlopeState>()(() => ({ isOn: false, cellMm: null }));
  /** The bands of each tile on the map, and which neighbours it was drawn with. */
  const drawn = new Map<string, { readonly data: Uint8Array; neighbours: string }>();
  let isInVideo = false;
  const isWanted = (): boolean => store.getState().isOn || isInVideo;
  /** What holds the map now; the last one counts. */
  let held: ((frame: PackFrame) => Ground | null) | null = null;
  /** Whether the last run ended without the slopes that it was to bring. */
  let hasFailed = false;
  const clear = (kept: ReadonlySet<string> = new Set()): void => {
    for (const id of drawn.keys()) {
      if (kept.has(id)) continue;
      drawn.delete(id);
      map.analysis.remove(id);
    }
  };
  map.analysis.setStyle('classes', { looks: slopeLooks });

  const update = newestOnly(async () => {
    hasFailed = false;
    const state = terrain.store.getState();
    const layer =
      state.status === 'ready'
        ? state.manifest.analysisGrid?.layers.find(({ key }) => key === 'elevation')
        : undefined;
    if (!isWanted() || state.status !== 'ready' || layer === undefined) {
      clear();
      store.setState({ cellMm: null });
      return;
    }
    const { frame, manifest, patches } = state;
    const ground = held === null ? groundOf(frame, [map.camera.view()], false) : held(frame);
    if (ground === null) return;
    const { box, metresPerPixel } = ground;
    const { cellMm: finest = 1000, levelCount = 1 } = manifest.analysisGrid?.frame ?? {};
    const { cellMm, tiles } = slopeViewOf(box, metresPerPixel, {
      cellMm: finest,
      levelCount,
      nativeLevel: Math.min(layer.nativeLevel, ...levelsIn(patches, finest, box)),
    });
    const idOf = ({ level, col, row }: (typeof tiles)[number]): string =>
      [SLOPES, manifest.contentHash, level, col, row].join('/');
    const missing = tiles.filter((tile) => !drawn.has(idOf(tile)));
    const made = await terrain.slopeTiles(missing);
    // Switched off meanwhile, or another pack: the next run, which is waiting, clears the map.
    if (terrain.store.getState() !== state || !isWanted()) return;
    if (!made.ok) {
      hasFailed = true;
      return;
    }
    for (const [i, tile] of missing.entries()) {
      const data = made.value[i];
      if (data !== undefined) drawn.set(idOf(tile), { data, neighbours: 'none yet' });
    }
    for (const tile of tiles) {
      const own = drawn.get(idOf(tile));
      if (own === undefined) continue;
      const { level, col, row } = tile;
      const near: string[] = [];
      const data = withMargin((dCol, dRow) => {
        const id = idOf({ level, col: col + dCol, row: row + dRow });
        const found = drawn.get(id);
        if (found !== undefined) near.push(id);
        return found?.data;
      });
      const neighbours = near.join(' ');
      if (neighbours === own.neighbours) continue;
      own.neighbours = neighbours;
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
    if (isWanted()) update(undefined);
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
    setInVideo(to) {
      if (to === isInVideo) return;
      isInVideo = to;
      update(undefined);
    },
    hold(views) {
      let last: { readonly frame: PackFrame; readonly ground: Ground | null } | null = null;
      const mine = (frame: PackFrame): Ground | null => {
        if (last?.frame !== frame) {
          const ground = groundOf(frame, views(), true);
          last = { frame, ground };
        }
        return last.ground;
      };
      held = mine;
      follow();
      return {
        async ready() {
          await update.idle();
          if (hasFailed) throw new Error('slopes: not worked out');
        },
        release() {
          if (held !== mine) return;
          held = null;
          follow();
        },
      };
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
