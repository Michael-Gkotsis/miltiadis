/**
 * The points and the margin of the sheet that is being placed, with their undo (M15-T07).
 *
 * @remarks
 * Owns: `createPlacedPoints`: what a press, a typed place or a file does to the points, the steps that can be
 * taken back, and what the points say after each.
 * Does not own: the file, its page and the requests to main (`placing.ts`), or the fit behind the points
 * (`../lib/sheet-points.ts`).
 * Runs in: Electron renderer.
 */
import type { Place } from '@miltiadis/domain/georef';
import type { StoreApi } from 'zustand/vanilla';
import type { PreparedSheet } from '@/shared/api/index.ts';
import {
  firstSaid,
  gridOf,
  judge,
  valueOf,
  type GridChoice,
  type Judgement,
  type Margin,
  type Paper,
  type PointDoubt,
  type Said,
  type SheetPoint,
} from '../lib/sheet-points.ts';

/** What can be taken back in the second step. */
export interface Placed {
  readonly points: readonly SheetPoint[];
  /** The corners of what is kept, in turn; null for all of the sheet. */
  readonly margin: Margin | null;
  /** What the file that these points came from did not say. */
  readonly doubts: readonly PointDoubt[];
}

/** What the second step knows. */
export interface PlacedPoints extends Placed {
  readonly sheet: PreparedSheet | null;
  /** Whether the place that the file states is taken. */
  readonly isByFile: boolean;
  readonly grid: GridChoice;
  readonly paper: Paper;
  /** The point that the planner works on. */
  readonly active: number | null;
  /** The corners of the margin are being moved. */
  readonly isCutting: boolean;
  readonly canUndo: boolean;
  readonly judged: Judgement;
}

/** What a planner does with the points. */
export interface PointActions {
  readonly setGrid: (grid: GridChoice) => void;
  readonly setPaper: (paper: Paper) => void;
  /** A press on the sheet. */
  readonly pressSheet: (at: Place) => void;
  /** A press on the map: the ground under the point that has none yet. */
  readonly pressMap: (place: Place) => void;
  readonly activate: (id: number) => void;
  readonly movePoint: (id: number, at: Place) => void;
  readonly say: (id: number, text: string) => void;
  readonly usePoint: (id: number, isUsed: boolean) => void;
  readonly removePoint: (id: number) => void;
  /** Puts these in the place of the points, with the grid that they are in when it is known. */
  readonly takePoints: (
    points: readonly SheetPoint[],
    grid: GridChoice | null,
    doubts: readonly PointDoubt[],
  ) => void;
  readonly setMargin: (margin: Margin | null) => void;
  readonly undo: () => void;
}

/** As many points as a sheet can have. */
const MOST_POINTS = 200;

/** What stands in the second step before anything is said. */
export const UNPLACED = {
  points: [],
  margin: null,
  doubts: [],
  active: null,
  isCutting: false,
  canUndo: false,
  paper: 'flat',
  isByFile: false,
} as const satisfies Partial<PlacedPoints>;

export interface PlacedPointsModel {
  readonly actions: PointActions;
  /** Says anew what the points give. */
  readonly judge: () => void;
  /** Nothing before now can be taken back. */
  readonly forget: () => void;
  /** Points and grid as the file itself has them. */
  readonly placeAsStated: (sheet: PreparedSheet) => void;
  /** Moves points and margin onto a drawing of the same page with `scale` times as many pixels. */
  readonly scale: (scale: Place) => void;
}

/** The points in `store`, whose other fields are left alone. */
export function createPlacedPoints(
  store: Pick<StoreApi<PlacedPoints>, 'getState' | 'setState'>,
): PlacedPointsModel {
  const now = store.getState;
  /** `before` has the grid only where a step changed it with the points. */
  let past: readonly {
    readonly before: Placed & Partial<Pick<PlacedPoints, 'grid'>>;
    readonly gesture: string | null;
  }[] = [];
  const judgeNow = (): void => {
    store.setState(({ points, grid, paper }) => ({ judged: judge(points, grid, paper) }));
  };
  const forget = (): void => {
    past = [];
    store.setState({ canUndo: false });
  };
  /** Changes the points or the margin as one step; those with the same `gesture` in a row are one. */
  const change = (next: Partial<Placed>, gesture: string | null = null): void => {
    const { points, margin, doubts } = now();
    const isMore = gesture !== null && past.at(-1)?.gesture === gesture;
    if (!isMore) past = [...past, { before: { points, margin, doubts }, gesture }];
    store.setState({ ...next, canUndo: true });
    if (next.points !== undefined) judgeNow();
  };
  const changePoint = (
    id: number,
    amend: (point: SheetPoint) => SheetPoint,
    gesture: string | null = null,
  ): void => {
    const { points } = now();
    change({ points: points.map((point) => (point.id === id ? amend(point) : point)) }, gesture);
  };

  /** Points and grid as the file itself has them. */
  const placeAsStated = ({ own }: PreparedSheet): void => {
    forget();
    store.setState({ ...UNPLACED, isByFile: own?.by === 'file' });
    if (own?.by === 'world-file') {
      const points = own.corners.map(({ sheet: at, ground: [e, n] }, i): SheetPoint => {
        const isDegrees = Math.abs(e) <= 180 && Math.abs(n) <= 90;
        const text = isDegrees ? `${String(n)}, ${String(e)}` : `${String(e)} ${String(n)}`;
        const said: Said = { by: 'text', text, isSuggested: true };
        return { id: i + 1, at, said, isUsed: true };
      });
      store.setState(({ grid }) => ({
        points,
        grid: points.every(({ said }) => said.by === 'text' && said.text.includes(','))
          ? { id: 'wgs84-geo', utmZone: null }
          : grid,
      }));
    }
    judgeNow();
  };

  const scale = ([across, down]: Place): void => {
    // The steps before are in the pixels of the other drawing.
    forget();
    const moved = ([x, y]: Place): Place => [x * across, y * down];
    store.setState(({ points, margin }) => {
      const [a, b, c, d] = margin ?? [];
      return {
        points: points.map((point) => ({ ...point, at: moved(point.at) })),
        margin: a && b && c && d ? [moved(a), moved(b), moved(c), moved(d)] : null,
      };
    });
    judgeNow();
  };

  const actions: PointActions = {
    setGrid(grid) {
      // The planner says it now.
      store.setState(({ doubts }) => ({
        grid,
        doubts: doubts.filter((doubt) => doubt !== 'grid'),
      }));
      judgeNow();
    },
    setPaper(paper) {
      store.setState({ paper });
      judgeNow();
    },
    pressSheet(at) {
      const { points, judged, grid, sheet } = now();
      if (sheet === null || points.length >= MOST_POINTS) return;
      const [x, y] = at;
      if (x < 0 || y < 0 || x > sheet.widthPx || y > sheet.heightPx) return;
      const id = Math.max(0, ...points.map((point) => point.id)) + 1;
      const point = { id, at, said: firstSaid(at, judged, grid), isUsed: true };
      store.setState({ active: id });
      change({ points: [...points, point] });
    },
    pressMap(place) {
      const { points, active, grid } = now();
      const on = gridOf(grid);
      const isOpen = (point: SheetPoint): boolean => valueOf(point, on) === null;
      const waiting =
        points.find((point) => point.id === active && isOpen(point)) ?? points.findLast(isOpen);
      if (waiting === undefined) return;
      changePoint(waiting.id, (point) => ({ ...point, said: { by: 'map', place } }));
    },
    activate(id) {
      store.setState({ active: id });
    },
    movePoint(id, [x, y]) {
      const { sheet } = now();
      if (sheet === null) return;
      const at: Place = [
        Math.min(Math.max(x, 0), sheet.widthPx),
        Math.min(Math.max(y, 0), sheet.heightPx),
      ];
      changePoint(id, (point) => ({ ...point, at }), `move-${String(id)}`);
    },
    say(id, text) {
      const said: Said = { by: 'text', text, isSuggested: false };
      changePoint(id, (point) => ({ ...point, said }), `say-${String(id)}`);
    },
    usePoint(id, isUsed) {
      changePoint(id, (point) => ({ ...point, isUsed }));
    },
    removePoint(id) {
      const points = now().points.filter((point) => point.id !== id);
      // Those that are set after the last one is gone come from no file.
      change(points.length === 0 ? { points, doubts: [] } : { points });
    },
    takePoints(points, taken, doubts) {
      const { points: old, margin, doubts: before, grid } = now();
      // Taken back, the old points stand in their own grid again: in another one they would lie elsewhere.
      past = [...past, { before: { points: old, margin, doubts: before, grid }, gesture: null }];
      store.setState({
        points: points.slice(0, MOST_POINTS),
        grid: taken ?? grid,
        doubts,
        canUndo: true,
      });
      judgeNow();
    },
    setMargin(margin) {
      change({ margin }, margin === null ? null : 'margin');
    },
    undo() {
      const last = past.at(-1);
      if (last === undefined) return;
      past = past.slice(0, -1);
      const { before } = last;
      // A grid that was chosen since then stays chosen, so nothing is in doubt about it.
      const isOpen = before.grid !== undefined || now().doubts.includes('grid');
      const doubts = before.doubts.filter((doubt) => doubt !== 'grid' || isOpen);
      store.setState({ ...before, doubts, canUndo: past.length > 0 });
      judgeNow();
    },
  };
  return { actions, judge: judgeNow, forget, placeAsStated, scale };
}
