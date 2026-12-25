/**
 * The heights along the lines that were drawn by measuring (M2 plan, T32).
 *
 * @remarks
 * Owns: asking for the heights along each line that is given, the section of each, which of them is open
 * in a card, and the station that is read there.
 * Does not own: the lines (`features/measure`; `widgets/map-canvas` hands them over), the way along one
 * (`../lib/path.ts`), the service (`shared/worker-client`) or anything on screen (`../ui`).
 * Runs in: Electron renderer.
 *
 * A line is asked about again when it is another object, so an unchanged one costs nothing. Of several
 * changes in a row only the newest is worked out (`newestOnly`).
 */
import type { Geodetic } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { newestOnly } from '@/shared/lib/index.ts';
import type { TerrainClient, TerrainState } from '@/shared/worker-client/index.ts';
import { steepestOf, walkAlong, type Legs, type Steepest } from '../lib/path.ts';
import { figuresOf, type Section } from '../lib/section.ts';
import { heightCellMm } from '../lib/sources.ts';
import type { Problem } from './answers.ts';

/** A drawn line: its own way first, then each branch. */
export interface DrawnLine {
  readonly id: number;
  readonly name: string;
  readonly paths: readonly Legs[];
  /** Another object once the line runs elsewhere. */
  readonly key: object;
}

/** The section along one way of a line. */
export interface PathAnswer {
  readonly section: Section;
  /** The place of each station. */
  readonly places: readonly Geodetic[];
  /** Where the points of the line lie, as parts of its length. */
  readonly stops: readonly number[];
  readonly steepest: Steepest | null;
  /** Some of it lies off the pack or where no height is known. */
  readonly hasGaps: boolean;
}

export interface OpenPath {
  readonly id: number;
  readonly path: number;
}

export interface DrawnLinesState {
  readonly lines: readonly DrawnLine[];
  /** By the id of the line; one entry for each of its ways. */
  readonly answers: ReadonlyMap<number, readonly (PathAnswer | Problem)[]>;
  readonly open: OpenPath | null;
  /** One of the lines is being moved, so that its answer is of a moment. */
  readonly isHeld: boolean;
  /** The part of the length, 0 to 1, that is read in the chart. */
  readonly cursor: number | null;
}

export interface DrawnLines {
  readonly store: StoreApi<DrawnLinesState>;
  /** All lines that are on the map now; `isHeld` while one of them is being moved. */
  readonly set: (lines: readonly DrawnLine[], isHeld: boolean) => void;
  readonly open: (path: OpenPath) => void;
  readonly close: () => void;
  readonly read: (part: number | null) => void;
}

/** The climb and the descent of each line with all its branches, where all heights are known. */
export function risesOf(
  answers: DrawnLinesState['answers'],
): Map<number, { readonly upM: number; readonly downM: number }> {
  const rises = new Map<number, { readonly upM: number; readonly downM: number }>();
  for (const [id, ways] of answers) {
    let [upM, downM] = [0, 0];
    const isKnown = ways.every((way) => {
      const figures = typeof way === 'string' || way.hasGaps ? null : figuresOf(way.section);
      upM += (figures?.climbMm ?? 0) / 1000;
      downM += (figures?.descentMm ?? 0) / 1000;
      return figures !== null;
    });
    if (isKnown) rises.set(id, { upM, downM });
  }
  return rises;
}

type Service = Pick<TerrainClient, 'store' | 'heightsAt'>;
type Ready = Extract<TerrainState, { readonly status: 'ready' }>;

/** Places in one question; the service takes at most 990. */
const PLACES = 900;

async function answerPath(
  terrain: Service,
  { frame, manifest }: Ready,
  legs: Legs,
): Promise<PathAnswer | Problem> {
  const cellMm = heightCellMm(manifest);
  const walk = walkAlong(frame, legs, cellMm);
  if (walk === null) return 'failed';
  const { stations, lengthMm, stops } = walk;
  const known = stations.flatMap(({ onGrid }) => (onGrid === null ? [] : [onGrid]));
  if (known.length === 0) return 'outside';
  const heights: (number | null)[] = [];
  let coarsestMm = 0;
  for (let i = 0; i < known.length; i += PLACES) {
    const found = await terrain.heightsAt(known.slice(i, i + PLACES));
    if (!found.ok) return 'failed';
    heights.push(...found.value.groundMm);
    coarsestMm = Math.max(coarsestMm, found.value.cellMm);
  }
  let next = 0;
  const groundMm = stations.map(({ onGrid }) => {
    if (onGrid === null) return null;
    next += 1;
    return heights[next - 1] ?? null;
  });
  const section = { lengthMm, cellMm: coarsestMm, groundMm, lineMm: null };
  return {
    ...{ section, stops, places: stations.map(({ at }) => at) },
    ...{ steepest: steepestOf(section), hasGaps: groundMm.includes(null) },
  };
}

const all = new WeakMap<Service, DrawnLines>();

function create(terrain: Service): DrawnLines {
  const store = createStore<DrawnLinesState>()(() => ({
    ...{ lines: [], answers: new Map(), open: null, isHeld: false, cursor: null },
  }));
  /** What each answer was worked out for. */
  const asked = new Map<number, object>();

  const work = newestOnly(async () => {
    const state = terrain.store.getState();
    if (state.status !== 'ready') return;
    for (const { id, key, paths } of store.getState().lines) {
      const { isHeld, open } = store.getState();
      // While a line is moved only an open card follows it; the release asks for the rest.
      if (asked.get(id) === key || (isHeld && open?.id !== id)) continue;
      const found: (PathAnswer | Problem)[] = [];
      for (const legs of paths) found.push(await answerPath(terrain, state, legs));
      // Another pack, or heights that came or went: all is asked again by the run that follows.
      if (terrain.store.getState() !== state) return;
      // Gone meanwhile, while a line that only moved on shows where it was a moment ago.
      if (!store.getState().lines.some((each) => each.id === id)) continue;
      asked.set(id, key);
      store.setState(({ answers }) => ({ answers: new Map(answers).set(id, found) }));
    }
  });
  terrain.store.subscribe(() => {
    asked.clear();
    store.setState({ answers: new Map(), cursor: null });
    work(undefined);
  });

  return {
    store,
    set(lines, isHeld) {
      const { answers, open } = store.getState();
      const ids = new Set(lines.map(({ id }) => id));
      for (const id of [...asked.keys()]) if (!ids.has(id)) asked.delete(id);
      const left = new Map([...answers].filter(([id]) => ids.has(id)));
      const isOpen = lines.some(({ id, paths }) => id === open?.id && open.path < paths.length);
      store.setState({
        ...{ lines, isHeld },
        ...(left.size === answers.size ? {} : { answers: left }),
        ...(open !== null && !isOpen ? { open: null, cursor: null } : {}),
      });
      work(undefined);
    },
    open(path) {
      store.setState({ open: path, cursor: null });
      work(undefined);
    },
    close() {
      store.setState({ open: null, cursor: null });
    },
    read(part) {
      store.setState({ cursor: part });
    },
  };
}

/** The drawn lines of the map that works with `terrain`. */
export function drawnLinesOf(terrain: Service): DrawnLines {
  let found = all.get(terrain);
  if (found === undefined) {
    found = create(terrain);
    all.set(terrain, found);
  }
  return found;
}
