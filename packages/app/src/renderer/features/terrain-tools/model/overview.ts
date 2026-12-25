/**
 * What several places see together: kept views that were chosen, or the places along a drawn line (M2 plan,
 * T63, T64; ADR-0081).
 *
 * @remarks
 * Owns: which of the two is open and for what, asking the terrain service from how many places each cell is
 * seen, the raster of the answer, and keeping the place of the eye on the line while one place of it is shown.
 * Does not own: the view from one place (`terrain-tools.ts`), the kept views (`kept.ts`), the heights along the
 * line (`drawn-lines.ts`), the classes (`../lib/seen-steps.ts`) or anything on screen (`../ui`).
 * Runs in: Electron renderer.
 *
 * INVARIANT: the answer lies in the memory of the service until the map has let go of it.
 */
import type { Geodetic } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { newestOnly } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { exposureLooks } from '../lib/looks.ts';
import { gridPointOf, type GridPlace } from '../lib/places.ts';
import { stationsAlong, stepsAlong, stepsForSeveral, type SeenStep } from '../lib/seen-steps.ts';
import type { Problem } from './answers.ts';
import type { DrawnLines, OpenPath, PathAnswer } from './drawn-lines.ts';
import type { TerrainTools } from './terrain-tools.ts';

export type Overview =
  | { readonly kind: 'several'; /** Of kept views. */ readonly ids: readonly number[] }
  | {
      readonly kind: 'along';
      readonly line: OpenPath;
      /** The whole line at once; else the view from one place of it, which the tools show. */
      readonly isWhole: boolean;
      /** Where that place is, as a part of the length, 0 to 1. */
      readonly part: number;
    };

export interface OverviewAnswer {
  readonly steps: readonly SeenStep[];
  /** Cells of each step, then: uncertain, hidden from all, not known. */
  readonly counts: readonly number[];
  /** By the id of a kept view, the part of its own area that it sees, 0 to 1. */
  readonly byId: ReadonlyMap<number, number>;
  /** Places that were looked from. */
  readonly places: number;
}

export interface OverviewState {
  readonly open: Overview | null;
  readonly answer: OverviewAnswer | null;
  readonly problem: Problem | null;
  readonly isWorking: boolean;
}

export interface OverviewWork {
  readonly store: StoreApi<OverviewState>;
  /** Shows what kept views see together. */
  readonly openSeveral: (ids: readonly number[]) => void;
  /** The same for every kept view that is on the map. */
  readonly openAll: () => void;
  readonly openAlong: (line: OpenPath) => void;
  readonly setWhole: (isWhole: boolean) => void;
  /** Moves the eye along the line; `part` of its length, 0 to 1. */
  readonly moveTo: (part: number) => void;
  readonly close: () => void;
}

export interface OverviewDeps {
  readonly map: Pick<MapAdapter, 'analysis'>;
  readonly terrain: Pick<TerrainClient, 'store' | 'exposure' | 'cancelStream'>;
  readonly tools: TerrainTools;
  readonly drawn: DrawnLines;
}

/** As many as the service takes in one question. */
export const MOST_VIEWS = 64;
const RASTER = 'overview';
/** The stream of its questions, apart from those of the viewsheds. */
const STREAM = 4;
/** A slider that rests this long is where it was meant to go: the exact view follows. */
const REST_MS = 150;
/** The eye that was moved by a key, and not taken elsewhere, stays on the line: in cells of the heights. */
const NEAR_STATIONS = 12;

const CLOSED: OverviewState = { open: null, answer: null, problem: null, isWorking: false };

/** The station whose place is nearest to `at`. */
function nearestStation({ places }: PathAnswer, at: Geodetic): number {
  const east = Math.cos((at.latDeg * Math.PI) / 180);
  let nearest = 0;
  let least = Infinity;
  for (const [i, { lonDeg, latDeg }] of places.entries()) {
    const square = ((lonDeg - at.lonDeg) * east) ** 2 + (latDeg - at.latDeg) ** 2;
    if (square < least) [nearest, least] = [i, square];
  }
  return nearest;
}

export function createOverview({ map, terrain, tools, drawn }: OverviewDeps): OverviewWork {
  const store = createStore<OverviewState>()(() => CLOSED);
  let isShown = false;
  /** Another object with every change of the question. */
  let question = {};
  /** The place where this module put the eye. */
  let eye: Geodetic | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const dropRaster = (): void => {
    if (isShown) map.analysis.remove(RASTER);
    isShown = false;
  };
  const pathOf = ({ id, path }: OpenPath): PathAnswer | null => {
    const found = drawn.store.getState().answers.get(id)?.[path];
    return typeof found === 'object' ? found : null;
  };

  /** The places to look from, with the kept view that each is, and the classes to tell. */
  const viewsOf = (open: Overview) => {
    const { observerMm, radiusM } = tools.settings.store.getState();
    if (open.kind === 'several') {
      const kept = tools.store.getState().kept.filter(({ id }) => open.ids.includes(id));
      const views = kept.map((each) => ({
        id: each.id,
        at: each.a,
        heightMm: each.observerMm,
        radiusMm: each.radiusM * 1000,
      }));
      return { views, stepsFor: stepsForSeveral };
    }
    const path = pathOf(open.line);
    const stations = path === null ? [] : stationsAlong(path.section.groundMm);
    const views = stations.flatMap((station) => {
      const at = path?.places[station];
      return at === undefined
        ? []
        : [{ id: null, at, heightMm: observerMm, radiusMm: radiusM * 1000 }];
    });
    return { views, stepsFor: stepsAlong };
  };

  const work = newestOnly(async () => {
    const asked = question;
    const state = terrain.store.getState();
    const { open } = store.getState();
    if (open === null || (open.kind === 'along' && !open.isWhole) || state.status !== 'ready')
      return;
    // The heights along the line are still being worked out; they ask again.
    if (open.kind === 'along' && pathOf(open.line) === null) return;
    const { views, stepsFor } = viewsOf(open);
    const onGrid = views.flatMap((view) => {
      const place: GridPlace | null = gridPointOf(state.frame, view.at);
      return place === null ? [] : [{ ...view, place }];
    });
    if (onGrid.length === 0) {
      dropRaster();
      store.setState({
        answer: null,
        problem: views.length === 0 ? null : 'outside',
        isWorking: false,
      });
      return;
    }
    const steps = stepsFor(onGrid.length);
    const { targetMm, blockMode, isCurved, showDeadGround } = tools.settings.store.getState();
    store.setState({ isWorking: true });
    const found = await terrain.exposure(
      {
        views: onGrid.map(({ place, heightMm, radiusMm }) => ({
          observer: place,
          observerHeightMm: heightMm,
          radiusMm,
        })),
        targetHeightMm: targetMm,
        blockMode,
        isCurved,
        steps: steps.map(({ from }) => from),
      },
      { stream: STREAM },
    );
    if (asked !== question || terrain.store.getState() !== state) {
      if (found.ok) found.value.release();
      return;
    }
    if (!found.ok) {
      dropRaster();
      store.setState({ answer: null, problem: 'failed', isWorking: false });
      return;
    }
    const { cellMm, originCol, originRow, cols, rows, offset, counts, byView, release } =
      found.value;
    isShown = true;
    map.analysis.upsert({
      id: RASTER,
      order: 1,
      kind: 'classes',
      frame: state.frame,
      cellMm,
      originCol,
      originRow,
      cols,
      rows,
      release,
      data: new Uint8Array(state.engine.memory.buffer, offset, cols * rows),
      style: {
        looks: exposureLooks(
          steps.map(({ shade }) => shade),
          showDeadGround,
        ),
        isUnordered: true,
        strengthOf: 'view',
      },
    });
    const byId = new Map<number, number>();
    for (const [i, { seen, marginal, hidden, unknown }] of byView.entries()) {
      const id = onGrid[i]?.id ?? null;
      const all = seen + marginal + hidden + unknown;
      if (id !== null && all > 0) byId.set(id, seen / all);
    }
    const answer = { steps, counts, byId, places: onGrid.length };
    store.setState({ answer, problem: null, isWorking: false });
  });
  const ask = (): void => {
    question = {};
    if (store.getState().isWorking) terrain.cancelStream(STREAM);
    work(undefined);
  };

  /** Puts the eye on the line, at `part` of it. */
  const place = (line: OpenPath, part: number, mode: 'quick' | 'full' | null): void => {
    const path = pathOf(line);
    const at = path?.places[Math.round(part * (path.places.length - 1))];
    if (at === undefined) return;
    eye = at;
    tools.moveView(at, mode);
  };

  const close = (): void => {
    const { open } = store.getState();
    if (open === null) return;
    clearTimeout(timer);
    question = {};
    terrain.cancelStream(STREAM);
    dropRaster();
    store.setState(CLOSED);
    const isOnePlace = open.kind === 'along' && !open.isWhole;
    if (!isOnePlace) tools.setAside(false);
    else if (eye !== null && tools.store.getState().places.observer === eye) tools.clearView();
    eye = null;
  };
  const start = (open: Overview): void => {
    close();
    tools.choose(null);
    tools.clearView();
    store.setState({ ...CLOSED, open });
  };

  tools.store.subscribe(({ places, kept }, before) => {
    const { open } = store.getState();
    if (open === null) return;
    if (open.kind === 'several' && kept !== before.kept) {
      const ids = open.ids.filter((id) => kept.some((each) => each.id === id));
      if (ids.length === 0) close();
      else if (ids.length !== open.ids.length) {
        store.setState({ open: { ...open, ids } });
        ask();
      }
    }
    if (places.observer === before.places.observer || places.observer === eye) return;
    const path = open.kind === 'along' && !open.isWhole ? pathOf(open.line) : null;
    if (open.kind !== 'along' || path === null || places.observer === null || eye === null) {
      // Somebody looks from one place again, or no more.
      if (places.observer !== null || eye !== null) close();
      return;
    }
    const last = path.places.length - 1;
    const station = nearestStation(path, places.observer);
    const isDragged = places.drag !== null || before.places.drag !== null;
    const isStep = Math.abs(station - Math.round(open.part * last)) <= NEAR_STATIONS;
    if (!isDragged && !isStep) {
      eye = null;
      close();
      return;
    }
    const part = station / Math.max(1, last);
    store.setState({ open: { ...open, part } });
    place(open.line, part, null);
  });
  drawn.store.subscribe(({ lines, answers, isHeld }, before) => {
    const { open } = store.getState();
    if (open?.kind !== 'along') return;
    const { id, path } = open.line;
    if ((lines.find((each) => each.id === id)?.paths.length ?? 0) <= path) {
      close();
      return;
    }
    const isOther = answers.get(id)?.[path] !== before.answers.get(id)?.[path];
    if (open.isWhole) {
      if (isOther) ask();
    } else if (isOther || (before.isHeld && !isHeld)) {
      place(open.line, open.part, isHeld ? 'quick' : 'full');
    }
  });
  tools.settings.store.subscribe(() => {
    ask();
  });
  terrain.store.subscribe((state) => {
    if (state.status === 'ready') ask();
    else {
      // Its memory goes to the next pack.
      question = {};
      dropRaster();
      store.setState({ answer: null, problem: null, isWorking: false });
    }
  });

  const openSeveral = (ids: readonly number[]): void => {
    const { open } = store.getState();
    const some = { kind: 'several', ids: ids.slice(0, MOST_VIEWS) } as const;
    if (open?.kind === 'several') store.setState({ open: some });
    else {
      start(some);
      tools.setAside(true);
    }
    ask();
  };

  return {
    store,
    close,
    openSeveral,
    openAll() {
      const views = tools.store
        .getState()
        .kept.filter(({ kind, isHidden }) => kind === 'view' && !isHidden);
      if (views.length > 0) openSeveral(views.map(({ id }) => id));
    },
    openAlong(line) {
      start({ kind: 'along', line, isWhole: false, part: 0 });
      place(line, 0, 'full');
    },
    setWhole(isWhole) {
      const { open } = store.getState();
      if (open?.kind !== 'along' || open.isWhole === isWhole) return;
      clearTimeout(timer);
      if (isWhole) {
        eye = null;
        store.setState({ ...CLOSED, open: { ...open, isWhole } });
        tools.clearView();
        tools.setAside(true);
        ask();
        return;
      }
      question = {};
      terrain.cancelStream(STREAM);
      dropRaster();
      store.setState({ ...CLOSED, open: { ...open, isWhole } });
      tools.setAside(false);
      place(open.line, open.part, 'full');
    },
    moveTo(part) {
      const { open } = store.getState();
      if (open?.kind !== 'along' || open.isWhole) return;
      store.setState({ open: { ...open, part } });
      place(open.line, part, 'quick');
      clearTimeout(timer);
      timer = setTimeout(() => {
        place(open.line, part, 'full');
      }, REST_MS);
    },
  };
}
