/**
 * Which parts of a drawn line are seen from a place (M2 plan, T62).
 *
 * @remarks
 * Owns: the line and the place that are asked about, and the answer for each station of the line.
 * Does not own: the heights along the line (`drawn-lines.ts`), choosing the place on the map
 * (`terrain-tools.ts`), the runs of a class (`../lib/seen-runs.ts`) or anything on screen (`../ui`).
 * Runs in: Electron renderer.
 *
 * The answer is a statement about the drawn line, not about somebody who moves along it (M5 does that).
 */
import type { Geodetic } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { newestOnly, gridPointOf } from '@/shared/lib/index.ts';
import type { TerrainClient } from '@/shared/worker-client/index.ts';
import { seenClassOf, seenRunsOf, type SeenClass, type SeenRun } from '../lib/seen-runs.ts';
import type { Problem } from './answers.ts';
import type { DrawnLines, OpenPath, PathAnswer } from './drawn-lines.ts';
import type { Kept } from './kept.ts';
import type { TerrainTools } from './terrain-tools.ts';

export interface SeenAnswer {
  /** The heights that it was worked out for. */
  readonly path: PathAnswer;
  /** By station. */
  readonly classes: readonly SeenClass[];
  readonly runs: readonly SeenRun[];
}

export interface SeenFromState {
  readonly line: OpenPath | null;
  /** Null until it is chosen; `keptId` is the kept view that it is the place of, and moves with. */
  readonly eye: { readonly at: Geodetic; readonly keptId: Kept['id'] | null } | null;
  readonly answer: SeenAnswer | null;
  readonly problem: Problem | null;
}

export interface SeenFrom {
  readonly store: StoreApi<SeenFromState>;
  /** Resolves once nothing is being worked out. */
  readonly settled: () => Promise<void>;
  /** Asks for the place on the map; the line keeps the one it had when that is called off. */
  readonly choosePlace: (line: OpenPath) => void;
  /** Looks at the line from `eye` at once, as a project that is opened does. */
  readonly openAt: (line: OpenPath, eye: NonNullable<SeenFromState['eye']>) => void;
  readonly close: () => void;
}

const CLOSED: SeenFromState = { line: null, eye: null, answer: null, problem: null };

export function createSeenFrom(
  terrain: Pick<TerrainClient, 'store' | 'sightsFrom'>,
  tools: TerrainTools,
  drawn: DrawnLines,
): SeenFrom {
  const store = createStore<SeenFromState>()(() => CLOSED);

  const ask = newestOnly(async () => {
    const state = terrain.store.getState();
    const { line, eye } = store.getState();
    if (line === null || eye === null || state.status !== 'ready') return;
    const path = drawn.store.getState().answers.get(line.id)?.[line.path];
    if (path === undefined) return;
    const observer = gridPointOf(state.frame, eye.at);
    if (typeof path === 'string' || observer === null) {
      store.setState({ answer: null, problem: typeof path === 'string' ? path : 'outside' });
      return;
    }
    const places = path.places.map((at) => gridPointOf(state.frame, at));
    const { observerMm, targetMm, blockMode, isCurved } = tools.settings.store.getState();
    const found = await terrain.sightsFrom({
      observer,
      targets: places.filter((place) => place !== null),
      blockMode,
      isCurved,
      observerHeightMm: observerMm,
      targetHeightMm: targetMm,
    });
    const now = store.getState();
    if (now.line !== line || now.eye !== eye || terrain.store.getState() !== state) return;
    if (!found.ok) {
      // The one thing that the service refuses of such a line is a part that lies too far away.
      const isFar = found.error.code === 'terrain.request';
      store.setState({ answer: null, problem: isFar ? 'far' : 'failed' });
      return;
    }
    let next = 0;
    const classes = places.map((place): SeenClass => {
      if (place === null) return 'unknown';
      next += 1;
      return seenClassOf(found.value.classes[next - 1] ?? 'unknown');
    });
    store.setState({ answer: { path, classes, runs: seenRunsOf(classes) }, problem: null });
  });

  const close = (): void => {
    store.setState(CLOSED);
  };
  drawn.store.subscribe(({ lines, answers }, before) => {
    const { line } = store.getState();
    if (line === null) return;
    const ways = lines.find(({ id }) => id === line.id)?.paths.length ?? 0;
    if (ways <= line.path) close();
    else if (answers.get(line.id) !== before.answers.get(line.id)) ask(undefined);
  });
  tools.store.subscribe(({ kept }, before) => {
    const { eye } = store.getState();
    if (kept === before.kept || eye?.keptId == null) return;
    const from = kept.find(({ id }) => id === eye.keptId);
    // Of a view that is gone its place stays, without its name.
    if (from === undefined) store.setState({ eye: { ...eye, keptId: null } });
    else if (from.a === eye.at) return;
    else store.setState({ eye: { ...eye, at: from.a } });
    ask(undefined);
  });
  tools.settings.store.subscribe(() => {
    ask(undefined);
  });
  terrain.store.subscribe(({ status }) => {
    if (status === 'ready') ask(undefined);
    else store.setState({ answer: null, problem: null });
  });

  return {
    store,
    settled: ask.idle,
    close,
    openAt(line, eye) {
      store.setState({ ...CLOSED, line, eye });
      ask(undefined);
    },
    choosePlace(line) {
      const { line: before } = store.getState();
      const isSame = before?.id === line.id && before.path === line.path;
      if (!isSame) store.setState({ ...CLOSED, line });
      tools.pick((picked) => {
        const { line: now, eye } = store.getState();
        if (picked === null) {
          // Of a card that never had a place, nothing is left to show.
          if (eye === null) close();
        } else if (now !== null) {
          store.setState({ eye: { at: picked.at, keptId: picked.kept?.id ?? null } });
          ask(undefined);
        }
      });
    },
  };
}
