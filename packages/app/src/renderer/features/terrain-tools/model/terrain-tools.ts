/**
 * The terrain tools of one map: sight line, height profile and what can be seen from a place
 * (M2 plan 8).
 *
 * @remarks
 * Owns: the tool in use, its places, asking the terrain service whenever they or the settings change,
 * and what can be seen as a raster on the map.
 * Does not own: what an event does to the places (`tool-points.ts`), the settings
 * (`analysis-settings.ts`), the service (`shared/worker-client`) or anything on screen (`../ui`).
 * Runs in: Electron renderer.
 *
 * One question of a kind is under way at a time, and the next one is for the newest places
 * (`newestOnly`), so a drag shows the answer of a moment ago and never an old one for long.
 *
 * INVARIANT: a part of a viewshed lies in the memory of the service until the map has let go of it.
 */
import type { PackManifest, Geodetic, Settings } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { newestOnly } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import type { TerrainClient, TerrainLayer } from '@/shared/worker-client/index.ts';
import { viewLooks } from '../lib/looks.ts';
import { gridPointOf, placeOf } from '../lib/places.ts';
import type { Section } from '../lib/section.ts';
import { heightCellMm } from '../lib/sources.ts';
import {
  createAnalysisSettings,
  type AnalysisSettings,
  type AnalysisSettingsStore,
} from './analysis-settings.ts';
import {
  NO_PLACES,
  withEndAt,
  withEvent,
  type PlaceEvent,
  type PlaceName,
  type Places,
  type TerrainTool,
} from './tool-points.ts';

type Sight = Extract<
  Awaited<ReturnType<TerrainClient['lineOfSight']>>,
  { readonly ok: true }
>['value'];

/** Why there is no answer. */
export type Problem = 'outside' | 'failed';

/** What is known of the line. */
export interface LineAnswer {
  readonly kind: 'sight' | 'profile';
  readonly section: Section;
  readonly sight: Sight['fromA'] | null;
  /** The first thing in the way. */
  readonly blockedAt: Geodetic | null;
}

/** What is known of what can be seen. */
export interface ViewAnswer {
  readonly counts: TerrainLayer['counts'];
  readonly cellMm: number;
  /** The quick first answer, which a finer one replaces. */
  readonly isPreview: boolean;
  /** Time from the question to the last part; null while parts are to come. */
  readonly tookMs: number | null;
  /** It was stopped, and shows what there was until then. */
  readonly isStopped: boolean;
  readonly isCached: boolean;
  /** Workers that did it. */
  readonly workers: number;
  readonly kernels: 'wasm' | 'ts';
}

export interface ToolsState {
  readonly tool: TerrainTool | null;
  readonly places: Places;
  /** The end of a line that follows the pointer until it is put down. */
  readonly loose: Geodetic | null;
  readonly line: LineAnswer | null;
  readonly lineProblem: Problem | null;
  readonly view: ViewAnswer | null;
  readonly viewProblem: Problem | null;
}

export interface TerrainTools {
  readonly store: StoreApi<ToolsState>;
  readonly settings: AnalysisSettingsStore;
  /** Takes a tool up, or puts the one in use down. What it made stays. */
  readonly choose: (tool: TerrainTool | null) => void;
  /** Another tool of the map was taken up, which has set the pointer already. */
  readonly leave: () => void;
  readonly send: (event: PlaceEvent) => void;
  /** Where the loose end of a line is; null off the map. */
  readonly follow: (at: Geodetic | null) => void;
  /** Moves a place by whole cells of the heights, as its arrow keys do; it stays on the grid. */
  readonly nudge: (end: PlaceName, east: number, north: number) => void;
  /** Takes a place up with its tool: the next tap or `Enter` puts it down. */
  readonly hold: (end: PlaceName) => void;
  /** Puts down, where it was, the end of a line that was picked up. */
  readonly letGo: () => void;
  /** Works a tool from a place, as the menu of the map does. */
  readonly from: (tool: TerrainTool, at: Geodetic) => void;
  readonly clearLine: () => void;
  readonly clearView: () => void;
  /** Ends the work on what can be seen; what is on the map stays. */
  readonly stopView: () => void;
  /** How much of the part under way is done, 0 to 1; null while nothing is. */
  readonly viewProgress: () => Promise<number | null>;
}

const NOTHING: Omit<ToolsState, 'tool'> = {
  ...{ places: NO_PLACES, loose: null },
  ...{ line: null, lineProblem: null, view: null, viewProblem: null },
};
/** The raster that every part of a single-band view takes, the quick one first. */
const VIEW = 'view';
/** Heights under this are marks for a height that is not known. */
const NO_HEIGHT_MM = -2_000_000_000;

type Service = Pick<
  TerrainClient,
  'store' | 'lineOfSight' | 'profile' | 'viewshed' | 'cancelStream'
>;
type MapParts = Pick<MapAdapter, 'analysis' | 'pointer'>;
/** The stream of a viewshed, so that a new one ends the one before. */
const VIEW_STREAM = 2;

/** `quick`: only the first, coarse answer; `recount`: the same cells for a target of another height. */
type ViewMode = 'quick' | 'full' | 'recount';

const tools = new WeakMap<MapParts, TerrainTools>();

/** How far a part reaches from `place`; it may be cut at the edge of the grid on some sides. */
function reachOf(layer: TerrainLayer, { xMm, yMm }: { xMm: number; yMm: number }): number {
  const { cellMm, originCol, originRow, cols, rows } = layer;
  return Math.max(
    xMm - originCol * cellMm,
    (originCol + cols) * cellMm - xMm,
    yMm - originRow * cellMm,
    (originRow + rows) * cellMm - yMm,
  );
}

function create(map: MapParts, terrain: Service, stored: Settings): TerrainTools {
  const store = createStore<ToolsState>()(() => ({ tool: null, ...NOTHING }));
  const settings = createAnalysisSettings(stored);
  /** The kind of line that is asked for, also after its tool was put down. */
  let kind: 'sight' | 'profile' = 'sight';
  /** Rasters on the map, by id, with the key of the part that each shows. */
  const shown = new Map<string, string>();

  const askLine = newestOnly(async () => {
    const state = terrain.store.getState();
    const { places, loose } = store.getState();
    const end = places.line?.b ?? loose;
    if (state.status !== 'ready' || places.line === null || end === null) return;
    const { frame } = state;
    const [a, b] = [gridPointOf(frame, places.line.a), gridPointOf(frame, end)];
    const isCurrent = (): boolean => {
      const { line } = store.getState().places;
      return line !== null && terrain.store.getState() === state;
    };
    const fail = (lineProblem: Problem): void => {
      if (isCurrent()) store.setState({ line: null, lineProblem });
    };
    if (a === null || b === null) {
      fail('outside');
      return;
    }
    if (kind === 'profile') {
      const found = await terrain.profile({ a, b });
      if (!isCurrent()) return;
      if (!found.ok) fail(found.error.code === 'terrain.outside' ? 'outside' : 'failed');
      else {
        const { lengthMm, cellMm, groundMm } = found.value;
        const section = { lengthMm, cellMm, groundMm, lineMm: null };
        const line: LineAnswer = { kind: 'profile', section, sight: null, blockedAt: null };
        store.setState({ line, lineProblem: null });
      }
      return;
    }
    const { observerMm, targetMm, blockMode, isCurved } = settings.store.getState();
    const heights = { observerHeightMm: observerMm, targetHeightMm: targetMm };
    const found = await terrain.lineOfSight({
      ...{ a, b, ...heights, blockMode, isCurved, hasProfile: true },
    });
    if (!isCurrent()) return;
    if (!found.ok) {
      fail(found.error.code === 'terrain.outside' ? 'outside' : 'failed');
      return;
    }
    const { from, to, lengthMm, cellMm, fromA, profile } = found.value;
    const block = fromA.firstBlockDistMm;
    const part = block === null || lengthMm === 0 ? null : block / lengthMm;
    const blockedAt =
      part === null
        ? null
        : placeOf(frame, {
            xMm: Math.round(from.xMm + (to.xMm - from.xMm) * part),
            yMm: Math.round(from.yMm + (to.yMm - from.yMm) * part),
          });
    const groundMm = [...(profile?.blockMm ?? [])].map((mm) => (mm < NO_HEIGHT_MM ? null : mm));
    const section = { lengthMm, cellMm, groundMm, lineMm: [...(profile?.lineMm ?? [])] };
    store.setState({
      line: { kind: 'sight', section, sight: fromA, blockedAt },
      lineProblem: null,
    });
  });

  const setLook = (): void => {
    const state = terrain.store.getState();
    const { targetMm, showDeadGround, isExact } = settings.store.getState();
    map.analysis.setSmooth(!isExact);
    const marginsMm = state.status === 'ready' ? state.marginsMm : [];
    map.analysis.setStyle('view', { looks: viewLooks(showDeadGround), targetMm, marginsMm });
  };

  const dropRaster = (id: string): void => {
    if (shown.delete(id)) map.analysis.remove(id);
  };
  const clearRasters = (): void => {
    for (const id of [...shown.keys()]) dropRaster(id);
  };

  /** Whether the run under way is worth ending for a newer one: a quick one is shown, late or not. */
  let isFullUnderWay = false;
  let underWay: ReturnType<Service['viewshed']> | null = null;
  const askView = newestOnly(async (mode: ViewMode) => {
    const isPreviewOnly = mode === 'quick';
    const state = terrain.store.getState();
    const { observer } = store.getState().places;
    if (state.status !== 'ready' || observer === null) return;
    const { frame, engine, kernels } = state;
    const place = gridPointOf(frame, observer);
    // An answer for a place of a moment ago is shown: a drag would else show none.
    const isCurrent = (): boolean =>
      store.getState().places.observer !== null && terrain.store.getState() === state;
    if (place === null) {
      clearRasters();
      store.setState({ view: null, viewProblem: 'outside' });
      return;
    }
    const { observerMm, targetMm, radiusM, blockMode, isCurved } = settings.store.getState();
    const radiusMm = radiusM * 1000;
    const startedAt = performance.now();
    const latest: { answer: ViewAnswer | null } = { answer: null };
    /** What finer parts of this view draw already. */
    let reachMm = 0;

    const put = (id: string, order: number, layer: TerrainLayer): void => {
      const { key, cellMm, originCol, originRow, cols, rows } = layer;
      if (shown.get(id) === key) {
        layer.release();
        return;
      }
      shown.set(id, key);
      map.analysis.upsert({
        ...{ id, order, kind: 'view', frame, cellMm, originCol, originRow, cols, rows },
        data: new Uint8Array(engine.memory.buffer, layer.offset, cols * rows * 4),
        ...(reachMm > 0 ? { hole: { ...place, radiusMm: reachMm } } : {}),
        release: layer.release,
      });
    };
    const onLayer = (layer: TerrainLayer): void => {
      if (!isCurrent()) {
        layer.release();
        return;
      }
      const reach = reachOf(layer, place);
      if (layer.isPreview && (layer.band > 0 || mode === 'recount')) {
        layer.release();
        return;
      }
      if (layer.isPreview) {
        put(VIEW, 1, layer);
        for (const id of [...shown.keys()]) if (id !== VIEW) dropRaster(id);
      } else if (layer.band === 0 && reach >= radiusMm) put(VIEW, 1, layer);
      else put(`${VIEW}-${String(layer.band)}`, 2 + layer.band, layer);
      if (!layer.isPreview) reachMm = Math.min(reach, radiusMm);
      const before = latest.answer?.isPreview === false ? latest.answer : null;
      const answer = {
        counts: added(before?.counts, before?.cellMm, layer),
        cellMm: before?.cellMm ?? layer.cellMm,
        isPreview: layer.isPreview,
        tookMs: null,
        isStopped: false,
        isCached: layer.isCached && before?.isCached !== false,
        ...{ workers: engine.workers, kernels },
      };
      latest.answer = answer;
      store.setState({ view: answer, viewProblem: null });
    };
    const heights = { observerHeightMm: observerMm, targetHeightMm: targetMm };
    const request = { observer: place, radiusMm, ...heights, blockMode, isCurved };
    const run = terrain.viewshed({ ...request, isPreviewOnly }, onLayer, { stream: VIEW_STREAM });
    isFullUnderWay = !isPreviewOnly;
    underWay = run;
    const ended = await run.done;
    isFullUnderWay = false;
    underWay = null;
    if (!isCurrent()) return;
    if (!ended.ok) {
      // Replaced by a newer question, which has waited for this one to end.
      if (ended.error.code === 'terrain.cancelled') return;
      clearRasters();
      store.setState({ view: null, viewProblem: 'failed' });
      return;
    }
    // The quick answer lay under the bands until the last of them came.
    if (!isPreviewOnly && shown.has(`${VIEW}-0`)) dropRaster(VIEW);
    if (latest.answer !== null && !isPreviewOnly) {
      store.setState({ view: { ...latest.answer, tookMs: performance.now() - startedAt } });
    }
  });
  const askViewAnew = (mode: ViewMode): void => {
    if (store.getState().places.observer === null) return;
    if (isFullUnderWay) terrain.cancelStream(VIEW_STREAM);
    askView(mode);
  };

  const clearView = (): void => {
    terrain.cancelStream(VIEW_STREAM);
    clearRasters();
    const { places } = store.getState();
    store.setState({ places: { ...places, observer: null }, view: null, viewProblem: null });
  };

  /** Takes the new places and asks about what is other in them. */
  const change = (next: Places): void => {
    const { tool, places } = store.getState();
    if (next === places) return;
    store.setState({ places: next, loose: null });
    if (next.line !== places.line) {
      if (next.line?.b == null) store.setState({ line: null, lineProblem: null });
      else askLine(undefined);
    }
    const isDragOver = places.drag !== null && next.drag === null;
    if (next.observer !== places.observer || (tool === 'view' && isDragOver)) {
      if (next.observer === null) clearView();
      else askViewAnew(next.drag === null ? 'full' : 'quick');
    }
  };
  const send = (event: PlaceEvent): void => {
    const { tool, places } = store.getState();
    if (tool !== null) change(withEvent(places, tool, event));
  };

  const take = (tool: TerrainTool): void => {
    const isOther = tool !== 'view' && tool !== kind;
    if (tool !== 'view') kind = tool;
    store.setState({ tool, loose: null });
    // The same line, read the other way.
    if (isOther) askLine(undefined);
    map.pointer.setMode('draw');
  };

  /** What was asked of a pack that is opened once more, because heights were added to it or removed. */
  let resting: { readonly manifest: PackManifest; readonly places: Places } | null = null;
  terrain.store.subscribe((state, before) => {
    if (state.status === 'ready') {
      setLook();
      if (resting?.manifest === state.manifest) {
        store.setState({ places: resting.places });
        if (resting.places.line !== null) askLine(undefined);
        if (resting.places.observer !== null) askViewAnew('full');
      }
      resting = null;
    } else {
      if (before.status === 'ready') {
        resting = { manifest: before.manifest, places: store.getState().places };
      }
      // The memory that the rasters lie in is given to the next pack.
      clearRasters();
      if (store.getState().tool !== null) map.pointer.setMode('navigate');
      store.setState({ tool: null, ...NOTHING });
    }
  });
  settings.store.subscribe((now: AnalysisSettings, before: AnalysisSettings) => {
    setLook();
    const has = (...keys: (keyof AnalysisSettings)[]): boolean =>
      keys.some((key) => now[key] !== before[key]);
    const isLineOther = has('observerMm', 'targetMm', 'blockMode', 'isCurved');
    if (isLineOther && kind === 'sight') askLine(undefined);
    if (has('observerMm', 'radiusM', 'blockMode', 'isCurved')) askViewAnew('full');
    else if (has('targetMm')) askViewAnew('recount');
  });
  setLook();

  return {
    store,
    settings,
    choose(tool) {
      if (tool === null) {
        if (store.getState().tool === null) return;
        map.pointer.setMode('navigate');
        store.setState({ tool: null, loose: null });
      } else if (terrain.store.getState().status === 'ready') take(tool);
    },
    leave() {
      store.setState({ tool: null, loose: null });
    },
    send,
    follow(at) {
      const { tool, places } = store.getState();
      const isLoose = tool !== null && tool !== 'view' && places.line?.b === null;
      if (!isLoose || at === null) return;
      store.setState({ loose: at });
      askLine(undefined);
    },
    nudge(end, east, north) {
      const state = terrain.store.getState();
      const { places } = store.getState();
      const now = end === 'observer' ? places.observer : places.line?.[end];
      const place = now == null || state.status !== 'ready' ? null : gridPointOf(state.frame, now);
      if (place === null || state.status !== 'ready') return;
      const { frame } = state;
      const stepMm = heightCellMm(state.manifest);
      const within = (mm: number, sizeM: number): number =>
        Math.min(Math.max(mm, 0), sizeM * 1000 - 1);
      const at = placeOf(frame, {
        xMm: within(place.xMm + east * stepMm, frame.widthM),
        yMm: within(place.yMm + north * stepMm, frame.heightM),
      });
      if (at !== null) change(withEndAt(places, end, at));
    },
    hold(end) {
      if (terrain.store.getState().status !== 'ready') return;
      take(end === 'observer' ? 'view' : kind);
      if (end !== 'observer') send({ type: 'hold', end });
    },
    letGo() {
      send({ type: 'hold', end: null });
    },
    from(tool, at) {
      if (terrain.store.getState().status !== 'ready') return;
      take(tool);
      const { places } = store.getState();
      if (tool !== 'view') store.setState({ places: { ...places, line: null, held: null } });
      send({ type: 'tap', at });
    },
    clearLine() {
      const { places } = store.getState();
      store.setState({
        places: { ...places, line: null, held: null, drag: null },
        ...{ loose: null, line: null, lineProblem: null },
      });
    },
    clearView,
    stopView() {
      const { view } = store.getState();
      if (!isFullUnderWay) return;
      terrain.cancelStream(VIEW_STREAM);
      if (view !== null) store.setState({ view: { ...view, isStopped: true } });
    },
    async viewProgress() {
      const now = await underWay?.progress();
      return now == null || now.count === 0 ? null : now.done / now.count;
    },
  };
}

/** Cells of all parts so far, in cells of the first one. */
function added(
  so: TerrainLayer['counts'] | undefined,
  cellMm: number | undefined,
  { counts, cellMm: own }: TerrainLayer,
): TerrainLayer['counts'] {
  if (so === undefined || cellMm === undefined) return counts;
  const times = (own / cellMm) ** 2;
  return {
    seen: so.seen + counts.seen * times,
    marginal: so.marginal + counts.marginal * times,
    hidden: so.hidden + counts.hidden * times,
    unknown: so.unknown + counts.unknown * times,
  };
}

/** The one set of terrain tools of `map`. */
export function terrainToolsOf(map: MapParts, terrain: Service, settings: Settings): TerrainTools {
  let found = tools.get(map);
  if (found === undefined) {
    found = create(map, terrain, settings);
    tools.set(map, found);
  }
  return found;
}
