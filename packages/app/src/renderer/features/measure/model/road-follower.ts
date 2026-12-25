/**
 * Keeps the course of the lines that run along roads up to date (M1 plan 8, ADR-0058).
 *
 * @remarks
 * Owns: when the roads are looked up again, and how near a point must lie to a road.
 * Does not own: finding the way (`../lib/roads`, which is loaded when it is first needed) or drawing it.
 * Runs in: Electron renderer.
 *
 * INVARIANT: a way is written only to the points and the pack that it was found for. Until then a leg
 * has no way, so it is straight and is not said to run along a road. Once asked, every leg has one: a
 * pack without roads, or a tile that cannot be read, gives ways that are no roads.
 */
import type { Geodetic } from '@miltiadis/domain';
import type { StoreApi } from 'zustand/vanilla';
import type { BasemapTiles, MapAdapter } from '@/shared/map-adapter/index.ts';
import { pixelOf } from '../lib/draw-live.ts';
import type { MeasureState } from './measure-state.ts';
import type { DrawingsStore } from './drawings.ts';
import { isPath } from './kinds.ts';
import type { Measurement, Way } from './measurement.ts';

/** How far a hand misses a road on the screen; on the ground it is held between these two. */
const REACH_PX = 24;
const REACH_LEAST_M = 30;
const REACH_MOST_M = 120;
const METRES_PER_DEGREE = 111_320;

/** The reach on the ground at the present zoom. */
function reachAt(map: MapAdapter, at: Geodetic): number {
  const north = { ...at, latDeg: at.latDeg + 0.001 };
  const [[ax, ay], [bx, by]] = [pixelOf(map.camera, at), pixelOf(map.camera, north)];
  const metres = (REACH_PX * 0.001 * METRES_PER_DEGREE) / Math.hypot(bx - ax, by - ay);
  return Math.min(REACH_MOST_M, Math.max(REACH_LEAST_M, metres));
}

type Paths = readonly (readonly Geodetic[])[];

const isSame = (one: Geodetic, other: Geodetic): boolean =>
  one.latDeg === other.latDeg && one.lonDeg === other.lonDeg;

/** Ways that say of every leg that it has no road, but of those in `known`. */
const withoutRoads = (paths: Paths, known: readonly Way[] = []): readonly Way[] =>
  paths.flatMap((path) =>
    path.slice(1).map((b, i): Way => {
      const a = path[i] ?? b;
      const way = known.find((each) => isSame(each.a, a) && isSame(each.b, b));
      return way ?? { a, b, points: [a, b], isRoad: false };
    }),
  );

interface Asked extends Pick<Measurement, 'points' | 'branches'> {
  readonly reachM: number;
  readonly tiles: BasemapTiles | null;
  /** A tile could not be read: next time every leg is asked again. */
  hasFailed: boolean;
  /** Its ways were written; when they are gone since, as after an undo, they are looked up again. */
  isAnswered: boolean;
}

export function createRoadFollower(
  map: MapAdapter,
  store: StoreApi<MeasureState>,
  refine: DrawingsStore['refine'],
) {
  /** What was last looked up for each drawing, and the reach it was drawn with. */
  const asked = new Map<number, Asked>();
  let askedDraft: Asked | null = null;

  const find = async (
    paths: Paths,
    asked: Asked,
    known: readonly Way[],
    isOver: () => boolean,
  ): Promise<readonly Way[] | null> => {
    const { tiles, reachM } = asked;
    // A saved line shows the course it was saved with until there is a map with roads.
    if (tiles === null) return withoutRoads(paths, known);
    try {
      const { followRoads } = await import('../lib/roads/follow.ts');
      return await followRoads(tiles, paths, { reachM, known, isOver });
    } catch {
      // The adapter has told of the files that stopped answering.
      asked.hasFailed = true;
      return withoutRoads(paths);
    }
  };

  const roadTiles = (): BasemapTiles | null => {
    const tiles = map.basemapTiles();
    return tiles?.hasRoads === true ? tiles : null;
  };

  const followDrawing = async (drawing: Measurement): Promise<void> => {
    const { id, points, branches, ways: before } = drawing;
    const [first] = points;
    if (first === undefined) return;
    const last = asked.get(id);
    const tiles = roadTiles();
    const reachM = last?.reachM ?? reachAt(map, first);
    const now: Asked = { points, branches, reachM, tiles, hasFailed: false, isAnswered: false };
    asked.set(id, now);
    // A newer question, another shape or the end of the drawing takes this one's place.
    const isOver = (): boolean => asked.get(id) !== now;
    const isKnown = last === undefined || (last.tiles === tiles && !last.hasFailed);
    const ways = await find([points, ...branches], now, isKnown ? before : [], isOver);
    if (ways === null || isOver()) return;
    now.isAnswered = true;
    refine((committed) => committed.map((each) => (each.id === id ? { ...each, ways } : each)));
  };

  const followDraft = async (points: readonly Geodetic[]): Promise<void> => {
    const [first] = points;
    if (first === undefined) return;
    const last = askedDraft;
    const [reachM, tiles] = [reachAt(map, first), roadTiles()];
    const now: Asked = { points, branches: [], reachM, tiles, hasFailed: false, isAnswered: false };
    askedDraft = now;
    const isOver = (): boolean => askedDraft !== now;
    const known = last?.hasFailed === true ? [] : store.getState().draftWays;
    const ways = await find([points], now, known, isOver);
    if (ways !== null && !isOver()) store.setState({ draftWays: ways });
  };

  const followAll = ({ committed, draft, nextShape }: MeasureState): void => {
    const tiles = roadTiles();
    const roads = committed.filter(({ shape }) => shape === 'roads');
    // Followed again later, a line is with the reach of that time.
    for (const id of asked.keys()) if (!roads.some((each) => each.id === id)) asked.delete(id);
    for (const drawing of roads) {
      const last = asked.get(drawing.id);
      const { points, branches, ways } = drawing;
      const isLost = last?.isAnswered === true && ways.length === 0 && points.length > 1;
      if (last?.points !== points || last.branches !== branches || last.tiles !== tiles || isLost) {
        void followDrawing(drawing);
      }
    }
    if (nextShape !== 'roads' || !isPath(draft.tool) || draft.points.length === 0) {
      askedDraft = null;
    } else if (
      draft.points.length > 1 &&
      draft.drag === null &&
      draft.points !== askedDraft?.points
    ) {
      void followDraft(draft.points);
    }
  };
  store.subscribe(followAll);
  map.onBasePack(() => {
    // The ways are those of the pack before, and so is what a draft was told.
    store.setState({ draftWays: [] });
    refine((committed) =>
      committed.map((each) => (each.ways.length === 0 ? each : { ...each, ways: [] })),
    );
    askedDraft = null;
    followAll(store.getState());
  });

  return {
    hasNoRoads: (): boolean => roadTiles() === null,
  };
}
