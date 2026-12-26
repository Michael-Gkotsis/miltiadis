/**
 * What several places see together: kept views that were chosen, or the places along a drawn line (M2 plan,
 * T63, T64; ADR-0081).
 *
 * @remarks
 * Owns: which of the two is open and for what, asking the terrain service from how many places each cell is
 * seen, and the raster of the answer.
 * Does not own: the view from one place (`terrain-tools.ts`) and keeping its eye on the line
 * (`eye-on-line.ts`), the kept views (`kept.ts`), the heights along the line (`drawn-lines.ts`), the classes
 * (`../lib/seen-steps.ts`) or anything on screen (`../ui`).
 * Runs in: Electron renderer.
 *
 * INVARIANT: the answer lies in the memory of the service until the map has let go of it.
 */
import { createStore, type StoreApi } from 'zustand/vanilla';
import { newestOnly, gridPointOf, type GridPlace } from '@/shared/lib/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { exposureLooks } from '../lib/looks.ts';
import {
  MOST_ALONG,
  stationsAlong,
  stepsAlong,
  stepsForSeveral,
  type SeenStep,
} from '../lib/seen-steps.ts';
import { cellsOf, type Problem } from './answers.ts';
import type { DrawnLines, OpenPath, PathAnswer } from './drawn-lines.ts';
import { createEyeOnLine } from './eye-on-line.ts';
import { isOffMap, type Kept } from './kept.ts';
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
  /** Cells of each step, then: uncertain, hidden from all, not known, probably hidden from all. */
  readonly counts: readonly number[];
  /** By the id of a kept view, the part of its own area that it sees, 0 to 1. */
  readonly byId: ReadonlyMap<number, number>;
  /** Places that were looked from. */
  readonly places: number;
  /** Of the line, from one of them to the next; null for kept views. */
  readonly apartMm: number | null;
  /** The cells that were counted. */
  readonly cellMm: number;
}

export interface OverviewState {
  readonly open: Overview | null;
  readonly answer: OverviewAnswer | null;
  readonly problem: Problem | null;
  readonly isWorking: boolean;
}

export interface OverviewWork {
  readonly store: StoreApi<OverviewState>;
  /** Resolves once nothing is being worked out. */
  readonly settled: () => Promise<void>;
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
/** Its raster; no step can name it, so it is in no video. */
export const OVERVIEW_RASTER = 'overview';
const RASTER = OVERVIEW_RASTER;
/** The stream of its questions, apart from those of the viewsheds. */
const STREAM = 4;
const CLOSED: OverviewState = { open: null, answer: null, problem: null, isWorking: false };

export function createOverview({ map, terrain, tools, drawn }: OverviewDeps): OverviewWork {
  const store = createStore<OverviewState>()(() => CLOSED);
  let isShown = false;
  /** Another object with every change of the question. */
  let question = {};

  const dropRaster = (): void => {
    if (isShown) map.analysis.remove(RASTER);
    isShown = false;
  };
  /** The heights along the line, why there are none, or undefined while they are worked out. */
  const pathOf = ({ id, path }: OpenPath): PathAnswer | Problem | undefined =>
    drawn.store.getState().answers.get(id)?.[path];
  const eye = createEyeOnLine(tools, () => {
    const { open } = store.getState();
    const path = open?.kind === 'along' ? pathOf(open.line) : undefined;
    return typeof path === 'object' ? path : null;
  });
  const fail = (problem: Problem): void => {
    dropRaster();
    store.setState({ answer: null, problem, isWorking: false });
  };

  /** The kept views that are counted: one that is hidden is not. */
  const viewsIn = (ids: readonly number[]): readonly Kept[] =>
    tools.store.getState().kept.filter((kept) => ids.includes(kept.id) && !isOffMap(kept));

  /** The places to look from, with the kept view that each is, and the classes to tell. */
  const questionOf = (open: Overview) => {
    if (open.kind === 'several') {
      const views = viewsIn(open.ids).map(({ id, a, observerMm, radiusM }) => ({
        id,
        at: a,
        heightMm: observerMm,
        radiusMm: radiusM * 1000,
      }));
      return { views, stepsFor: stepsForSeveral, apartMm: null };
    }
    const path = pathOf(open.line);
    if (typeof path !== 'object') return path;
    const { observerMm, radiusM } = tools.settings.store.getState();
    const { groundMm, lengthMm } = path.section;
    const views = stationsAlong(groundMm).flatMap((station) => {
      const at = path.places[station];
      return at === undefined
        ? []
        : [{ id: null, at, heightMm: observerMm, radiusMm: radiusM * 1000 }];
    });
    const apartMm = lengthMm / Math.max(1, Math.min(MOST_ALONG, groundMm.length) - 1);
    return { views, stepsFor: stepsAlong, apartMm };
  };

  const work = newestOnly(async () => {
    const asked = question;
    const state = terrain.store.getState();
    const { open } = store.getState();
    if (open === null || (open.kind === 'along' && !open.isWhole) || state.status !== 'ready')
      return;
    const wanted = questionOf(open);
    if (wanted === undefined) {
      // The heights along the line are still being worked out; they ask again.
      store.setState({ isWorking: true });
      return;
    }
    if (typeof wanted === 'string') {
      fail(wanted);
      return;
    }
    const { views, stepsFor, apartMm } = wanted;
    const onGrid = views.flatMap((view) => {
      const place: GridPlace | null = gridPointOf(state.frame, view.at);
      return place === null ? [] : [{ ...view, place }];
    });
    if (onGrid.length === 0) {
      fail('outside');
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
      fail(found.error.code === 'terrain.heap-full' ? 'memory' : 'failed');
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
    for (const [i, own] of byView.entries()) {
      const id = onGrid[i]?.id ?? null;
      const all = cellsOf(own);
      if (id !== null && all > 0) byId.set(id, own.seen / all);
    }
    const answer = { steps, counts, byId, places: onGrid.length, apartMm, cellMm };
    store.setState({ answer, problem: null, isWorking: false });
  });
  const ask = (): void => {
    question = {};
    if (store.getState().isWorking) terrain.cancelStream(STREAM);
    work(undefined);
  };

  const close = (): void => {
    const { open } = store.getState();
    if (open === null) return;
    question = {};
    terrain.cancelStream(STREAM);
    dropRaster();
    store.setState(CLOSED);
    if (open.kind === 'along' && !open.isWhole) eye.remove();
    else tools.setAside(false);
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
      const ids = viewsIn(open.ids).map(({ id }) => id);
      if (ids.length === 0) close();
      else if (ids.length !== open.ids.length) {
        store.setState({ open: { ...open, ids } });
        ask();
      }
    }
    const isOnePlace = open.kind === 'along' && !open.isWhole;
    const part = eye.follow(places, before.places, isOnePlace ? open.part : null);
    // Somebody looks from one place again, or no more.
    if (part === 'left') close();
    else if (part !== 'same' && isOnePlace) {
      store.setState({ open: { ...open, part } });
      eye.put(part, null);
    }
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
      eye.put(open.part, isHeld ? 'quick' : 'full');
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
    settled: work.idle,
    close,
    openSeveral,
    openAll() {
      const views = tools.store
        .getState()
        .kept.filter((kept) => kept.kind === 'view' && !isOffMap(kept));
      if (views.length > 0) openSeveral(views.map(({ id }) => id));
    },
    openAlong(line) {
      start({ kind: 'along', line, isWhole: false, part: 0 });
      eye.put(0, 'full');
    },
    setWhole(isWhole) {
      const { open } = store.getState();
      if (open?.kind !== 'along' || open.isWhole === isWhole) return;
      if (isWhole) {
        eye.forget();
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
      eye.put(open.part, 'full');
    },
    moveTo(part) {
      const { open } = store.getState();
      if (open?.kind !== 'along' || open.isWhole) return;
      store.setState({ open: { ...open, part } });
      eye.slide(part);
    },
  };
}
