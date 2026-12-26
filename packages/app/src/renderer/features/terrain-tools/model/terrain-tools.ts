/**
 * The terrain tools of one map: sight line, height profile and what can be seen from a place
 * (M2 plan 8).
 *
 * @remarks
 * Owns: the tool in use, its places, asking the terrain service whenever they or the settings change, what
 * can be seen as a raster on the map, and the list of what was kept with which of it is open.
 * Does not own: what an event does to the places (`tool-points.ts`), the settings
 * (`analysis-settings.ts`), what is kept and closed (`kept.ts`), a place that is asked for (`picking.ts`),
 * the questions (`answers.ts`), the service (`shared/worker-client`) or anything on screen (`../ui`).
 * Runs in: Electron renderer.
 *
 * One question of a kind is under way at a time, and the next one is for the newest places
 * (`newestOnly`), so a drag shows the answer of a moment ago and never an old one for long.
 *
 * A kept line or view that is open is the one the tools work on: what changes the places or the heights
 * changes it too. Closed, it keeps its own.
 *
 * INVARIANT: a part of a viewshed lies in the memory of the service until the map has let go of it, but for
 * large ones, which are copied: held there, they would leave no room to work out the next part.
 */
import type { PackManifest, Geodetic, Settings } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { Group } from '@/entities/map-project/index.ts';
import { newestOnly, gridPointOf, placeOf } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import type { TerrainLayer } from '@/shared/worker-client/index.ts';
import { viewLooks } from '../lib/looks.ts';
import { heightCellMm } from '../lib/sources.ts';
import {
  createAnalysisSettings,
  type AnalysisSettings,
  type AnalysisSettingsStore,
} from './analysis-settings.ts';
import {
  added,
  areInside,
  answerLine,
  rasterOf,
  reachOf,
  type LineAnswer,
  type Problem,
  type Service,
} from './answers.ts';
import { createKeptWork, isOffMap, isSameWork, type Kept } from './kept.ts';
import { createPicking, type Picked } from './picking.ts';
import {
  NO_PLACES,
  withEndAt,
  withEvent,
  type PlaceEvent,
  type PlaceName,
  type Places,
  type TerrainTool,
} from './tool-points.ts';

/** The part of the memory of the terrain that the viewshed on the map may hold: about 30 MB of the smallest. */
const HELD_SHARE = 24;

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
  /** Whether the eye lies in a cell with a building or trees; false until the answer is whole. */
  readonly isInside: boolean;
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
  /** What was kept, oldest first, also what is open. */
  readonly kept: readonly Kept[];
  /** The groups of the project, as `followGroups` said them last. */
  readonly groups: readonly Group[];
  /** The kept line, and the kept view, that the tools work on. */
  readonly openLine: number | null;
  readonly openView: number | null;
  /** The next tap is a place for whoever called `pick`. */
  readonly isPicking: boolean;
  /** Counts the times that names were asked for, so that their first field takes the focus; 0 for not. */
  readonly naming: number;
}

export interface TerrainTools {
  readonly store: StoreApi<ToolsState>;
  readonly settings: AnalysisSettingsStore;
  /** Resolves once nothing is being worked out. */
  readonly settled: () => Promise<void>;
  /** Takes a tool up, or puts the one in use down. What it made stays. */
  readonly choose: (tool: TerrainTool | null) => void;
  /** Another tool of the map was taken up, which has set the pointer already. */
  readonly leave: () => void;
  /** `by`: the tool the event is for, when it is not the one in use. */
  readonly send: (event: PlaceEvent, by?: TerrainTool) => void;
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
  /** Asks for a place on the map, with every tool put down; `null` when it was called off. */
  readonly pick: (then: (picked: Picked | null) => void) => void;
  /** Answers `pick`; null calls it off. */
  readonly putPicked: (picked: Picked | null) => void;
  /** Keeps a view from `at` with the heights of now, without opening its card; its id. */
  readonly addView: (at: Geodetic) => number;
  /**
   * Puts the place of the eye at `at`. `ask`: `quick` for the coarse answer of a place that moves on, null where
   * the change that is under way asks by itself.
   */
  readonly moveView: (at: Geodetic, ask: 'quick' | 'full' | null) => void;
  /** Takes the closed views off the map, but for their places, or brings them back. */
  readonly setAside: (isAside: boolean) => void;
  /** Takes the line away; a kept one stays on the map, closed. */
  readonly clearLine: () => void;
  readonly clearView: () => void;
  /** Keeps the line, or the view, on the map and asks for its names. */
  readonly keep: (what: 'line' | 'view') => void;
  /** Works on a kept one again; `isNaming` puts the focus on its label. */
  readonly open: (id: number, isNaming?: boolean) => void;
  readonly rename: (id: number, to: Partial<Pick<Kept, 'label' | 'names'>>) => void;
  readonly setHidden: (id: number, isHidden: boolean) => void;
  /** Says how the groups of the project are now: which are hidden, and which are locked. */
  readonly followGroups: (groups: readonly Group[]) => void;
  /** The group that takes what is kept next, unless it is hidden or locked then. */
  readonly setNextGroup: (groupId: number | null) => void;
  /** Shows these alone, or with `null` again all that is not hidden; it is not saved. */
  readonly showOnly: (ids: readonly number[] | null) => void;
  /** Puts these on the map again where they were taken off to spare memory. */
  readonly bringBack: (ids: readonly number[]) => void;
  /** Whether its group keeps it from changes: it is then neither renamed nor removed. */
  readonly isLocked: (id: number) => boolean;
  readonly remove: (id: number) => void;
  /**
   * Puts `kept` in the place of all that is kept: one that asks something new comes without an answer. The
   * next id is above `lastId`. With `isAnew` nothing of the work before stays on the map; without it what
   * was open is open again.
   */
  readonly replaceKept: (kept: readonly Kept[], lastId: number, isAnew: boolean) => void;
  /** Asks what is asked now of the pack that `open` opens; another pack that is opened starts anew. */
  readonly carryOver: (open: () => Promise<void>) => Promise<void>;
  /** The tool that the line on the map was made with. */
  readonly lineTool: () => 'sight' | 'profile';
  /** Ends the work on what can be seen; what is on the map stays. */
  readonly stopView: () => void;
  /** How much of the part under way is done, 0 to 1; null while nothing is. */
  readonly viewProgress: () => Promise<number | null>;
}

const NOTHING: Omit<ToolsState, 'tool' | 'kept' | 'groups' | 'naming' | 'isPicking'> = {
  places: NO_PLACES,
  loose: null,
  line: null,
  lineProblem: null,
  view: null,
  viewProblem: null,
  openLine: null,
  openView: null,
};
/** The raster that every part of a single-band view takes, the quick one first. */
const VIEW = 'view';
/** Whether a raster is of the view that the tools work on, in one of its bands or as a whole. */
export const isRasterOfOpenView = (rasterId: string): boolean =>
  rasterId === VIEW || rasterId.startsWith(`${VIEW}-`);
type MapParts = Pick<MapAdapter, 'analysis' | 'pointer'>;
/** The stream of a viewshed, so that a new one ends the one before. */
const VIEW_STREAM = 2;

/** `quick`: only the first, coarse answer; `recount`: the same cells for a target of another height. */
type ViewMode = 'quick' | 'full' | 'recount';

const tools = new WeakMap<MapParts, TerrainTools>();

function create(map: MapParts, terrain: Service, stored: Settings): TerrainTools {
  const store = createStore<ToolsState>()(() => ({
    tool: null,
    kept: [],
    groups: [],
    naming: 0,
    isPicking: false,
    ...NOTHING,
  }));
  const settings = createAnalysisSettings(stored);
  /** The kind of line that is asked for, also after its tool was put down. */
  let kind: 'sight' | 'profile' = 'sight';
  /** Rasters on the map, by id, with the key of the part that each shows. */
  const shown = new Map<string, { readonly key: string; readonly heldBytes: number }>();

  const amend = (id: number, to: Partial<Kept>): void => {
    store.setState(({ kept }) => ({
      kept: kept.map((each) => {
        if (each.id !== id) return each;
        const next = { ...each, ...to };
        return { ...next, isAway: isAwayOf(next) };
      }),
    }));
  };
  const keptWork = createKeptWork({
    map,
    terrain,
    amend,
    settings: settings.store.getState,
    list: () => store.getState().kept,
    isOpen: (id) => {
      const { openLine, openView } = store.getState();
      return id === openLine || id === openView;
    },
  });
  const groupOf = (id: number | null): Group | undefined =>
    store.getState().groups.find((each) => each.id === id);
  const isLocked = (id: number): boolean => {
    const its = store.getState().kept.find((each) => each.id === id);
    return its !== undefined && groupOf(its.groupId)?.isLocked === true;
  };
  /** Whether a kept one is kept from this change: what is open is then let go of, and stays as it is. */
  const isHeld = (id: number, to: Partial<Kept>): boolean => {
    const its = store.getState().kept.find((each) => each.id === id);
    if (its === undefined || !isLocked(id)) return false;
    // SAFETY: the keys of a part of a kept one are those of its type.
    return Object.keys(to).some((key) => {
      const [now, next] = [its[key as keyof Kept], to[key as keyof Kept]];
      return JSON.stringify(now) !== JSON.stringify(next);
    });
  };
  /** Writes the places and the heights of now into what is open. */
  const stamp = (): void => {
    const { places, openLine, openView } = store.getState();
    const { observerMm, targetMm, radiusM } = settings.store.getState();
    const { line, observer } = places;
    if (openLine !== null && line?.b != null) {
      const to = { kind, a: line.a, b: line.b, observerMm, targetMm };
      if (isHeld(openLine, to)) store.setState({ openLine: null });
      else amend(openLine, to);
    }
    if (openView !== null && observer !== null) {
      const to = { a: observer, observerMm, targetMm, radiusM };
      if (isHeld(openView, to)) store.setState({ openView: null });
      else amend(openView, to);
    }
  };
  const refreshAll = (): void => {
    keptWork.refresh(store.getState().kept.map(({ id }) => id));
  };

  const askLine = newestOnly(async () => {
    const state = terrain.store.getState();
    const { places, loose } = store.getState();
    const end = places.line?.b ?? loose;
    if (state.status !== 'ready' || places.line === null || end === null) return;
    const { openLine } = store.getState();
    const question = { ...settings.store.getState(), kind, a: places.line.a, b: end };
    const found = await answerLine(terrain, state.frame, question);
    const now = store.getState();
    if (now.places.line === null || terrain.store.getState() !== state) return;
    const answer =
      typeof found === 'string'
        ? { line: null, lineProblem: found }
        : { line: found, lineProblem: null };
    store.setState(answer);
    // An answer that comes after another one was opened is not that one's.
    if (openLine !== null && openLine === now.openLine && now.places.line.b !== null) {
      amend(openLine, { line: answer.line, problem: answer.lineProblem });
    }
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
    const { places, openView } = store.getState();
    const { observer } = places;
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
      if (shown.get(id)?.key === layer.key) {
        layer.release();
        return;
      }
      const raster = rasterOf(state, layer, place, reachMm);
      const { data, overGround } = raster;
      const bytes = data.length + (overGround?.length ?? 0);
      const others = [...shown].reduce(
        (sum, [of, { heldBytes }]) => sum + (of === id ? 0 : heldBytes),
        0,
      );
      const isHeld = others + bytes <= engine.memory.buffer.byteLength / HELD_SHARE;
      shown.set(id, { key: layer.key, heldBytes: isHeld ? bytes : 0 });
      if (isHeld) {
        map.analysis.upsert({ ...raster, id, order, release: layer.release });
        return;
      }
      const copy = { data: data.slice(), ...(overGround && { overGround: overGround.slice() }) };
      layer.release();
      map.analysis.upsert({ ...raster, ...copy, id, order });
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
        workers: engine.workers,
        kernels,
        isInside: false,
      };
      latest.answer = answer;
      store.setState({ view: answer, viewProblem: null });
    };
    const heights = { observerHeightMm: observerMm, targetHeightMm: targetMm };
    const request = { observer: place, radiusMm, ...heights, blockMode, isCurved };
    const run = terrain.viewshed({ ...request, isPreviewOnly }, onLayer, { stream: VIEW_STREAM });
    isFullUnderWay = !isPreviewOnly;
    underWay = run;
    const inside = isPreviewOnly ? null : areInside(terrain, [place], blockMode);
    const ended = await run.done;
    const [isInside = false] = (await inside) ?? [];
    isFullUnderWay = false;
    underWay = null;
    if (!isCurrent()) return;
    if (!ended.ok) {
      // Replaced by a newer question, which has waited for this one to end.
      if (ended.error.code === 'terrain.cancelled') return;
      clearRasters();
      const isFull = ended.error.code === 'terrain.heap-full';
      store.setState({ view: null, viewProblem: isFull ? 'memory' : 'failed' });
      return;
    }
    // The quick answer lay under the bands until the last of them came.
    if (!isPreviewOnly && shown.has(`${VIEW}-0`)) dropRaster(VIEW);
    if (latest.answer !== null && !isPreviewOnly) {
      if (openView !== null && openView === store.getState().openView) {
        amend(openView, { counts: latest.answer.counts, problem: null });
      }
      store.setState({
        view: { ...latest.answer, isInside, tookMs: performance.now() - startedAt },
      });
    }
  });
  const askViewAnew = (mode: ViewMode): void => {
    if (store.getState().places.observer === null) return;
    if (isFullUnderWay) terrain.cancelStream(VIEW_STREAM);
    askView(mode);
  };

  /** Parts the tools from the kept one that is open, which is then drawn on its own. */
  const closeLine = (): void => {
    const { openLine } = store.getState();
    if (openLine === null) return;
    store.setState({ openLine: null });
    keptWork.refresh([openLine]);
  };
  const closeView = (): void => {
    const { openView } = store.getState();
    if (openView === null) return;
    store.setState({ openView: null });
    keptWork.refresh([openView]);
  };
  const clearLine = (): void => {
    closeLine();
    const { places } = store.getState();
    store.setState({
      places: { ...places, line: null, held: null, drag: null },
      loose: null,
      line: null,
      lineProblem: null,
    });
  };
  const clearView = (): void => {
    terrain.cancelStream(VIEW_STREAM);
    closeView();
    clearRasters();
    const { places } = store.getState();
    store.setState({
      places: { ...places, observer: null, held: places.held === 'observer' ? null : places.held },
      view: null,
      viewProblem: null,
    });
  };

  /** Off the map and out of its card. */
  const putAway = (id: number): void => {
    const { openLine, openView } = store.getState();
    if (id === openLine) clearLine();
    if (id === openView) clearView();
    keptWork.drop(id);
  };

  const picking = createPicking((isPicking) => {
    store.setState({ isPicking });
  });
  const putPicked = (picked: Picked | null): void => {
    picking.answer(picked, () => {
      if (store.getState().tool === null) map.pointer.setMode('navigate');
    });
  };

  let nextGroup: number | null = null;
  let onlyIds: ReadonlySet<number> | null = null;
  /** What is shown alone is shown whatever it or its group says. */
  const isAwayOf = ({ id, groupId, isHidden }: Pick<Kept, 'id' | 'groupId' | 'isHidden'>) =>
    onlyIds === null ? isHidden || groupOf(groupId)?.isHidden === true : !onlyIds.has(id);
  /** Takes off the map what is away now, and puts back what is not. */
  const sortOut = (): void => {
    const before = store.getState().kept;
    const kept = before.map((each) => {
      const isAway = isAwayOf(each);
      return isAway === each.isAway ? each : { ...each, isAway };
    });
    const changed = kept.filter((each, i) => each !== before[i]);
    if (changed.length === 0) return;
    store.setState({ kept });
    for (const { id, isAway } of changed) if (isAway) putAway(id);
    keptWork.refresh(changed.filter((each) => !isOffMap(each)).map(({ id }) => id));
  };

  let lastId = 0;
  const numberFor = (its: TerrainTool): number =>
    1 + Math.max(0, ...store.getState().kept.map((each) => (each.kind === its ? each.number : 0)));
  /** A new one with the heights of now, without an answer yet. */
  const newKept = (which: TerrainTool, a: Geodetic, b: Geodetic | null): Kept => {
    const { observerMm, targetMm, radiusM } = settings.store.getState();
    lastId += 1;
    if (onlyIds !== null) onlyIds = new Set([...onlyIds, lastId]);
    const its = groupOf(nextGroup);
    const groupId = its === undefined || its.isHidden || its.isLocked ? null : its.id;
    return {
      id: lastId,
      kind: which,
      number: numberFor(which),
      label: '',
      names: { a: '', b: '' },
      a,
      b,
      observerMm,
      targetMm,
      radiusM,
      groupId,
      isHidden: false,
      isAway: false,
      isLeftOut: false,
      problem: null,
      line: null,
      counts: null,
    };
  };
  const keep = (what: 'line' | 'view'): void => {
    const { places, line, view, openLine, openView, kept, naming } = store.getState();
    const a = what === 'view' ? places.observer : (places.line?.a ?? null);
    const b = what === 'view' ? null : (places.line?.b ?? null);
    const isKept = (what === 'view' ? openView : openLine) !== null;
    if (a === null || (what === 'line' && b === null) || isKept) return;
    const added: Kept =
      what === 'view'
        ? { ...newKept('view', a, b), counts: view?.counts ?? null }
        : { ...newKept(kind, a, b), line };
    store.setState({
      kept: [...kept, added],
      naming: naming + 1,
      ...(what === 'view' ? { openView: added.id } : { openLine: added.id }),
    });
  };

  const open = (id: number, isNaming = false): void => {
    const { kept, openLine, openView, naming, tool } = store.getState();
    const found = kept.find((each) => each.id === id);
    if (found === undefined || terrain.store.getState().status !== 'ready') return;
    store.setState({ naming: isNaming ? naming + 1 : 0 });
    if (id === openLine || id === openView) return;
    const { a, b, observerMm, targetMm, radiusM } = found;
    const now = settings.store.getState();
    const isOtherHeight = observerMm !== now.observerMm || targetMm !== now.targetMm;
    if (found.kind === 'view') {
      clearView();
      // Both cards show the same heights: a kept line with others keeps its own.
      if (isOtherHeight && openLine !== null) clearLine();
      settings.change({ observerMm, targetMm, radiusM });
      keptWork.drop(id);
      const { places } = store.getState();
      store.setState({ places: { ...places, observer: a, drag: null }, openView: id });
      amend(id, { isHidden: false, isLeftOut: false });
      askViewAnew('full');
      return;
    }
    clearLine();
    if (isOtherHeight && openView !== null) clearView();
    ({ kind } = found);
    settings.change({ observerMm, targetMm });
    const { places } = store.getState();
    store.setState({
      places: { ...places, line: { a, b }, held: null, drag: null },
      openLine: id,
      line: found.line,
      ...(tool === null || tool === 'view' ? {} : { tool: kind }),
    });
    amend(id, { isHidden: false, isLeftOut: false });
    askLine(undefined);
  };

  /** Takes the new places and asks about what is other in them. */
  const change = (next: Places): void => {
    const { places } = store.getState();
    if (next === places) return;
    store.setState({ places: next, loose: null });
    stamp();
    if (next.line !== places.line) {
      if (next.line?.b == null) store.setState({ line: null, lineProblem: null });
      else askLine(undefined);
    }
    const isDragOver = places.drag !== null && next.drag === null;
    if (next.observer !== places.observer || (places.drag?.end === 'observer' && isDragOver)) {
      if (next.observer === null) clearView();
      else askViewAnew(next.drag === null ? 'full' : 'quick');
    }
  };
  /** Whether `event` makes another view than the one that is open: anywhere but on its place. */
  const isOtherView = (event: PlaceEvent, { observer, held }: Places): boolean => {
    if (observer === null || held === 'observer') return false;
    if (event.type === 'tap') return event.isOn?.(observer) !== true;
    return event.type === 'dragStart' && !event.isOn(observer);
  };
  const send = (event: PlaceEvent, by = store.getState().tool): void => {
    if (by === null) return;
    const { places, openLine, openView, kept } = store.getState();
    if (by === 'view') {
      if (openView !== null && isOtherView(event, places)) closeView();
      else if (openView !== null && event.type === 'tap' && places.held !== 'observer') {
        // A tap on the place of a kept view picks it up, as with an end of a line.
        store.setState({ places: { ...places, held: 'observer' } });
        return;
      }
    }
    const next = withEvent(places, by, event);
    const { line } = next;
    if (openLine !== null && line?.a !== places.line?.a && line?.b !== places.line?.b) closeLine();
    if (event.type === 'abort') {
      // A new one that is taken back brings the kept one back that it had closed.
      const lineAgain = kept.find(({ a, b }) => b !== null && a === line?.a && b === line.b);
      const viewAgain = kept.find(({ a, b }) => b === null && a === next.observer);
      if (lineAgain !== undefined) store.setState({ openLine: lineAgain.id });
      if (viewAgain !== undefined) {
        keptWork.drop(viewAgain.id);
        store.setState({ openView: viewAgain.id });
      }
    }
    change(next);
  };

  const take = (tool: TerrainTool): void => {
    putPicked(null);
    const isOther = tool !== 'view' && tool !== kind;
    if (tool !== 'view') kind = tool;
    const { places } = store.getState();
    const isLetGo = tool !== 'view' && places.held === 'observer';
    store.setState({ tool, loose: null, places: isLetGo ? { ...places, held: null } : places });
    if (isOther) stamp();
    // The same line, read the other way.
    if (isOther) askLine(undefined);
    map.pointer.setMode('draw');
  };

  /** What was asked of the pack before: one that is opened once more, with other heights, is asked again. */
  let resting:
    | ({ readonly manifest: PackManifest } & Pick<ToolsState, 'places' | 'openLine' | 'openView'>)
    | null = null;
  let isCarried = false;
  terrain.store.subscribe((state, before) => {
    if (state.status === 'ready') {
      setLook();
      if (resting !== null && (isCarried || resting.manifest === state.manifest)) {
        const { places, openLine, openView } = resting;
        store.setState({ places, openLine, openView });
        if (resting.places.line !== null) askLine(undefined);
        if (resting.places.observer !== null) askViewAnew('full');
      }
      resting = null;
      isCarried = false;
      refreshAll();
    } else {
      if (before.status === 'ready') {
        const { places, openLine, openView } = store.getState();
        resting = { manifest: before.manifest, places, openLine, openView };
      }
      // The memory that the rasters lie in is given to the next pack.
      clearRasters();
      for (const { id } of store.getState().kept) keptWork.drop(id);
      putPicked(null);
      if (store.getState().tool !== null) map.pointer.setMode('navigate');
      store.setState({ tool: null, ...NOTHING });
    }
  });
  settings.store.subscribe((now: AnalysisSettings, before: AnalysisSettings) => {
    setLook();
    stamp();
    const has = (...keys: (keyof AnalysisSettings)[]): boolean =>
      keys.some((key) => now[key] !== before[key]);
    const isLineOther = has('observerMm', 'targetMm', 'blockMode', 'isCurved');
    if (isLineOther && kind === 'sight') askLine(undefined);
    if (has('observerMm', 'radiusM', 'blockMode', 'isCurved')) askViewAnew('full');
    else if (has('targetMm')) askViewAnew('recount');
    if (has('blockMode', 'isCurved')) refreshAll();
  });
  setLook();

  return {
    store,
    settings,
    async settled() {
      await Promise.all([askLine.idle(), askView.idle(), keptWork.settled()]);
    },
    async carryOver(open) {
      isCarried = true;
      await open();
      // Nothing was opened: the pack is the one before.
      if (terrain.store.getState().status === 'ready') isCarried = false;
    },
    choose(tool) {
      if (tool === null) {
        putPicked(null);
        if (store.getState().tool === null) return;
        map.pointer.setMode('navigate');
        store.setState({ tool: null, loose: null });
      } else if (terrain.store.getState().status === 'ready') take(tool);
    },
    leave() {
      // The pointer is the other tool's already.
      picking.answer(null);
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
      // The place of a view that is not kept goes to the next tap anyway.
      if (end !== 'observer' || store.getState().openView !== null) send({ type: 'hold', end });
    },
    letGo() {
      send({ type: 'hold', end: null });
    },
    from(tool, at) {
      if (terrain.store.getState().status !== 'ready') return;
      take(tool);
      if (tool === 'view') closeView();
      else closeLine();
      const { places } = store.getState();
      if (tool !== 'view') store.setState({ places: { ...places, line: null, held: null } });
      send({ type: 'tap', at });
    },
    pick(then) {
      if (terrain.store.getState().status !== 'ready') return;
      putPicked(null);
      store.setState({ tool: null, loose: null });
      picking.ask(then);
      map.pointer.setMode('draw');
    },
    putPicked,
    addView(at) {
      const added = newKept('view', at, null);
      store.setState(({ kept }) => ({ kept: [...kept, added] }));
      keptWork.refresh([added.id]);
      return added.id;
    },
    moveView(at, ask) {
      if (store.getState().openView !== null) closeView();
      const { places } = store.getState();
      store.setState({ places: { ...places, observer: at } });
      if (ask !== null) askViewAnew(ask);
    },
    setAside(isAside) {
      keptWork.setAside(isAside);
      if (!isAside) refreshAll();
    },
    clearLine,
    clearView,
    keep,
    open,
    rename(id, to) {
      if (!isHeld(id, to)) amend(id, to);
    },
    setHidden(id, isHidden) {
      // First, so that its card closes without working it out once more.
      if (onlyIds !== null) {
        const others = [...onlyIds].filter((each) => each !== id);
        onlyIds = new Set(isHidden ? others : [...others, id]);
      }
      amend(id, { isHidden, isLeftOut: false });
      if (isHidden) putAway(id);
      else keptWork.refresh([id]);
    },
    setNextGroup(groupId) {
      nextGroup = groupId;
    },
    followGroups(groups) {
      store.setState({ groups });
      sortOut();
    },
    showOnly(ids) {
      onlyIds = ids === null ? null : new Set(ids);
      sortOut();
    },
    isLocked,
    bringBack(ids) {
      const left = store.getState().kept.filter((each) => each.isLeftOut && ids.includes(each.id));
      for (const { id } of left) amend(id, { isLeftOut: false });
      keptWork.refresh(left.map(({ id }) => id));
    },
    remove(id) {
      if (isLocked(id)) return;
      store.setState(({ kept }) => ({ kept: kept.filter((each) => each.id !== id) }));
      putAway(id);
    },
    replaceKept(list, last, isAnew) {
      if (isAnew) onlyIds = null;
      const kept = list.map((each) => ({ ...each, isAway: isAwayOf(each) }));
      const before = store.getState();
      const isOther = (id: number | null): boolean => {
        const was = before.kept.find((each) => each.id === id);
        return (
          id !== null &&
          (was === undefined ||
            !isSameWork(
              was,
              kept.find((each) => each.id === id),
            ))
        );
      };
      const wereOpen = [before.openLine, before.openView].filter(isOther);
      if (isAnew || isOther(before.openLine)) clearLine();
      if (isAnew || isOther(before.openView)) clearView();
      const changed = [...before.kept, ...kept].map(({ id }) => id).filter(isOther);
      for (const id of changed) keptWork.drop(id);
      lastId = last;
      store.setState({ kept, naming: 0 });
      keptWork.refresh(changed);
      if (isAnew) return;
      for (const id of wereOpen) {
        const its = kept.find((each) => each.id === id);
        if (its !== undefined && !isOffMap(its)) open(its.id);
      }
    },
    lineTool: () => kind,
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

/** The one set of terrain tools of `map`. */
export function terrainToolsOf(map: MapParts, terrain: Service, settings: Settings): TerrainTools {
  let found = tools.get(map);
  if (found === undefined) {
    found = create(map, terrain, settings);
    tools.set(map, found);
  }
  return found;
}
