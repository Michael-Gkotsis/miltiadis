/**
 * Keeps the course of the lines that run along roads up to date (M1 plan 8, ADR-0058).
 *
 * @remarks
 * Owns: when the roads are looked up again, and how near a point must lie to a road.
 * Does not own: finding the way (`../lib/roads`, which is loaded when it is first needed) or drawing it.
 * Runs in: Electron renderer.
 *
 * INVARIANT: a way is written only to the points that it was found for. Until then a line keeps the
 * ways of the legs that did not change, and the others are straight.
 */
import type { Geodetic } from '@miltiadis/domain';
import type { StoreApi } from 'zustand/vanilla';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { pixelOf } from '../lib/draw-live.ts';
import type { MeasureState } from './measure-session.ts';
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

type Paths = Pick<Measurement, 'points' | 'branches'>;

export function createRoadFollower(map: MapAdapter, store: StoreApi<MeasureState>) {
  /** What was last looked up for each drawing, and the reach it was drawn with. */
  const asked = new Map<number, Paths & { readonly reachM: number }>();
  let askedDraft: readonly Geodetic[] = [];

  const find = async (paths: Paths, reachM: number): Promise<readonly Way[] | null> => {
    const tiles = map.basemapTiles();
    if (tiles === null) return null;
    try {
      const { followRoads } = await import('../lib/roads/follow.ts');
      return await followRoads(tiles, [paths.points, ...paths.branches], reachM);
    } catch {
      // The adapter has told of the files that stopped answering; the line stays straight.
      return null;
    }
  };

  const followDrawing = async (drawing: Measurement): Promise<void> => {
    const { id, points, branches } = drawing;
    const [first] = points;
    if (first === undefined) return;
    const reachM = asked.get(id)?.reachM ?? reachAt(map, first);
    asked.set(id, { points, branches, reachM });
    const ways = await find(drawing, reachM);
    if (ways === null) return;
    const { committed } = store.getState();
    store.setState({
      committed: committed.map((each) =>
        each.id === id && each.points === points && each.branches === branches
          ? { ...each, ways }
          : each,
      ),
    });
  };

  const followDraft = async (points: readonly Geodetic[]): Promise<void> => {
    askedDraft = points;
    const [first] = points;
    if (first === undefined) return;
    const ways = await find({ points, branches: [] }, reachAt(map, first));
    if (ways !== null && store.getState().draft.points === points) {
      store.setState({ draftWays: ways });
    }
  };

  store.subscribe(({ committed, draft, nextShape }) => {
    for (const drawing of committed) {
      const last = asked.get(drawing.id);
      if (drawing.shape !== 'roads') {
        // Followed again later, it is with the reach of that time.
        if (last !== undefined) asked.delete(drawing.id);
      } else if (last?.points !== drawing.points || last.branches !== drawing.branches) {
        void followDrawing(drawing);
      }
    }
    if (nextShape !== 'roads' || draft.tool !== 'distance') askedDraft = [];
    else if (draft.points.length > 1 && draft.drag === null && draft.points !== askedDraft) {
      void followDraft(draft.points);
    }
  });

  return {
    hasNoRoads: (): boolean => map.basemapTiles() === null,
  };
}
