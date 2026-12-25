/**
 * The window "Import map sheet": from the file to the finished sheet (M15-T07).
 *
 * @remarks
 * Owns: `createPlacing`: the steps and what each of them knows, the points with their undo, what is under
 * way, and why something did not work.
 * Does not own: reading, drawing and building (main), what the points say (`../lib/sheet-points.ts`), the
 * list of sheets (`map-sheets.ts`) or the window (`../ui`).
 * Runs in: Electron renderer.
 *
 * Main works on one file. Whatever is asked for makes the answers before it worthless, so every request
 * takes a new number and an answer with an older one is dropped.
 */
import type { MapSheet, PackManifest } from '@miltiadis/domain';
import type { Place } from '@miltiadis/domain/georef';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { OpenPack, PackStore } from '@/entities/terrain-pack/index.ts';
import type {
  ChosenSheet,
  PreparedSheet,
  RefusedSheet,
  SheetOrigin,
  SheetPage,
  Sheets,
} from '@/shared/api/index.ts';
import {
  firstMargin,
  firstSaid,
  gridOf,
  judge,
  pointOf,
  savedPoint,
  valueOf,
  type GridChoice,
  type Judgement,
  type Margin,
  type Paper,
  type Said,
  type SheetPoint,
} from '../lib/sheet-points.ts';
import type { MapSheets, SheetWords } from './map-sheets.ts';

/** What is under way. */
export type PlacingWork = 'reading' | 'looking' | 'preparing' | 'building';
export type ChosenFile = Extract<ChosenSheet, { outcome: 'pdf' | 'picture' }>;

/** What can be taken back in the second step. */
export interface Placed {
  readonly points: readonly SheetPoint[];
  /** The corners of what is kept, in turn; null for all of the sheet. */
  readonly margin: Margin | null;
}

export interface PlacingState extends Placed {
  readonly isOpen: boolean;
  readonly step: 'file' | 'place';
  readonly work: PlacingWork | null;
  readonly fault: Pick<RefusedSheet, 'reason' | 'details'> | null;
  /** A drawing that its program saves as PDF first. */
  readonly saveFirst: Extract<ChosenSheet, { outcome: 'save-first' }> | null;
  readonly file: ChosenFile | null;
  readonly page: number;
  /** The page as it is shown; null until it is drawn, and for a picture. */
  readonly look: SheetPage | null;
  readonly layersOff: readonly string[];
  readonly dpi: number;
  readonly words: SheetWords;
  readonly isWhiteClear: boolean;
  /** The sheet that is placed anew; null for a new one. */
  readonly replaces: string | null;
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

export interface Placing {
  readonly store: StoreApi<PlacingState>;
  readonly open: () => void;
  /** Opens a sheet of the pack again, with its points, or at the corners of its margin. */
  readonly openAnew: (sheet: MapSheet, isCutting: boolean) => void;
  /** Closes the window and stops what is under way. */
  readonly close: () => void;
  readonly choose: (from: SheetOrigin) => Promise<void>;
  readonly showPage: (page: number) => void;
  readonly setLayer: (id: string, isOn: boolean) => void;
  readonly set: (
    change: Partial<
      Pick<PlacingState, 'dpi' | 'words' | 'isWhiteClear' | 'isCutting' | 'isByFile'>
    >,
  ) => void;
  /** To the second step. */
  readonly prepare: () => Promise<void>;
  /** Back to the file, or stops what is under way. */
  readonly back: () => void;
  readonly stop: () => void;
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
  /** Puts these in the place of the points. */
  readonly takePoints: (points: readonly SheetPoint[]) => void;
  readonly setMargin: (margin: Margin | null) => void;
  readonly undo: () => void;
  readonly build: () => Promise<void>;
}

const NO_WORDS: SheetWords = { name: '', source: '', marking: '' };
export const FIRST_DPI = 300;
/** UNITS: points of 1/72 inch to one. */
const PT_PER_INCH = 72;
/** What main draws at most. */
const MOST_PX = 400_000_000;
const MOST_SIDE_PX = 65_536;
const DPIS = [100, 150, 200, 300, 400, 600] as const;
/** As many points as a sheet can have. */
const MOST_POINTS = 200;
const LONGEST_NAME = 120;

/** The sharpnesses at which `page` can be drawn, the coarsest first. */
export function dpisFor(page: Pick<SheetPage, 'widthPt' | 'heightPt'> | null): readonly number[] {
  if (page === null) return DPIS;
  const { widthPt, heightPt } = page;
  return DPIS.filter((dpi) => {
    const [width, height] = [(widthPt * dpi) / PT_PER_INCH, (heightPt * dpi) / PT_PER_INCH];
    return width * height <= MOST_PX && Math.max(width, height) <= MOST_SIDE_PX;
  });
}

const zoneOf = ({ frame }: PackManifest): number => frame.utmZone;

/** What stands in the second step before anything is said. */
const UNPLACED = {
  points: [],
  margin: null,
  active: null,
  isCutting: false,
  canUndo: false,
  paper: 'flat',
  isByFile: false,
} as const satisfies Partial<PlacingState>;

export interface PlacingDeps {
  readonly api: Pick<Sheets, 'choose' | 'look' | 'prepare' | 'build' | 'cancel'>;
  readonly packs: PackStore;
  readonly sheets: Pick<MapSheets, 'take' | 'holdBack'>;
}

export function createPlacing({ api, packs, sheets }: PlacingDeps): Placing {
  const packNow = (): OpenPack | null => packs.store.getState().pack;
  const closed = (): PlacingState => {
    const pack = packNow();
    const grid: GridChoice = {
      id: 'wgs84-utm',
      utmZone: pack === null ? 1 : zoneOf(pack.manifest),
    };
    return {
      isOpen: false,
      step: 'file',
      work: null,
      fault: null,
      saveFirst: null,
      file: null,
      page: 1,
      look: null,
      layersOff: [],
      dpi: FIRST_DPI,
      words: NO_WORDS,
      isWhiteClear: false,
      replaces: null,
      sheet: null,
      grid,
      ...UNPLACED,
      judged: judge([], grid, 'flat'),
    };
  };
  const store = createStore<PlacingState>()(closed);
  const now = store.getState;

  /** The number of the last request. */
  let asked = 0;
  let past: readonly { readonly before: Placed; readonly gesture: string | null }[] = [];

  /** Runs one request; `null` when it was overtaken, stopped or refused, which is then shown. */
  async function ask<Answer extends { readonly outcome: string }>(
    work: PlacingWork,
    request: () => Promise<
      | { readonly ok: true; readonly value: Answer | RefusedSheet }
      | { readonly ok: false; readonly error: { readonly code: string } }
    >,
  ): Promise<Answer | null> {
    asked += 1;
    const mine = asked;
    store.setState({ work, fault: null });
    const reply = await request();
    if (mine !== asked) return null;
    store.setState({ work: null });
    if (!reply.ok) {
      const isStopped = reply.error.code === 'user.cancelled';
      if (!isStopped) store.setState({ fault: { reason: 'failed', details: reply.error.code } });
      return null;
    }
    const { value } = reply;
    if (value.outcome !== 'refused') return value as Answer;
    // SAFETY: only a refusal has this outcome.
    const { reason, details } = value as RefusedSheet;
    store.setState({ fault: { reason, details } });
    return null;
  }

  const look = async (page: number, layersOff: readonly string[] | null): Promise<void> => {
    store.setState({ page });
    const answer = await ask<SheetPage>('looking', () => api.look(page, layersOff));
    if (answer === null) return;
    const dpis = dpisFor(answer);
    store.setState(({ dpi }) => ({
      look: answer,
      layersOff: answer.layers.filter(({ isOn }) => !isOn).map(({ id }) => id),
      dpi: dpis.includes(dpi) ? dpi : (dpis.at(-1) ?? dpi),
    }));
  };

  const judgeNow = (): void => {
    store.setState(({ points, grid, paper }) => ({ judged: judge(points, grid, paper) }));
  };
  const forget = (): void => {
    past = [];
    store.setState({ canUndo: false });
  };
  /** Changes the points or the margin as one step; those with the same `gesture` in a row are one. */
  const change = (next: Partial<Placed>, gesture: string | null = null): void => {
    const { points, margin } = now();
    const isMore = gesture !== null && past.at(-1)?.gesture === gesture;
    if (!isMore) past = [...past, { before: { points, margin }, gesture }];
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

  const drawing = () => {
    const { file, page, dpi, layersOff } = now();
    return file?.outcome === 'pdf' ? { page, dpi, layersOff } : null;
  };

  const choose = async (from: SheetOrigin): Promise<void> => {
    const before = now();
    const answer = await ask<ChosenSheet>('reading', () => api.choose(from));
    if (answer === null) return;
    if (answer.outcome === 'refused') return;
    const fresh = { ...closed(), isOpen: true };
    if (answer.outcome === 'save-first') {
      store.setState({ ...fresh, saveFirst: answer });
      return;
    }
    const name = answer.file.name.replace(/\.[^.]+$/u, '').slice(0, LONGEST_NAME);
    // The source and the marking are mostly those of the sheet before.
    const { source, marking } = before.words;
    store.setState({ ...fresh, file: answer, words: { name, source, marking } });
    if (answer.outcome === 'pdf') await look(1, null);
  };

  const stop = (): void => {
    asked += 1;
    store.setState({ work: null });
    void api.cancel(false);
  };
  const close = (): void => {
    if (!now().isOpen) return;
    asked += 1;
    past = [];
    store.setState(closed());
    sheets.holdBack(null);
    void api.cancel(true);
  };
  // The sheet would come to lie beside a pack that is no longer open.
  packs.store.subscribe(({ pack }, before) => {
    if (pack?.mountId !== before.pack?.mountId) close();
  });

  return {
    store,
    open() {
      if (packNow() !== null) store.setState({ ...closed(), isOpen: true });
    },
    openAnew(sheet, isCutting) {
      const pack = packNow();
      const { file, placed, margin } = sheet;
      if (pack === null) return;
      past = [];
      const { name, source, marking, sheetId, isWhiteClear } = sheet;
      store.setState({
        ...closed(),
        isOpen: true,
        step: 'place',
        words: { name, source, marking },
        isWhiteClear,
        replaces: sheetId,
      });
      const run = async (): Promise<void> => {
        const origin = { by: 'sheet', mountId: pack.mountId, sheetId } as const;
        const chosen = await ask<ChosenSheet>('reading', () => api.choose(origin));
        if (chosen?.outcome !== 'pdf' && chosen?.outcome !== 'picture') return;
        store.setState({
          file: chosen,
          page: file.page ?? 1,
          dpi: file.dpi ?? FIRST_DPI,
          layersOff: file.layersOff,
        });
        const ready = await ask<PreparedSheet>('preparing', () => api.prepare(drawing()));
        if (ready === null) return;
        placeAsStated(ready);
        const corners = margin?.map(({ xMilli, yMilli }): Place => [xMilli / 1000, yMilli / 1000]);
        const [a, b, c, d] = corners ?? [];
        store.setState({
          sheet: ready,
          margin: a && b && c && d ? [a, b, c, d] : isCutting ? firstMargin(ready) : null,
          isCutting,
          isByFile: placed.by === 'file',
        });
        if (placed.by === 'points') {
          const grid = { id: placed.grid, utmZone: placed.utmZone };
          const points = placed.points.map((point) => pointOf(point, gridOf(grid)));
          store.setState({ grid, paper: placed.paper, points });
        }
        judgeNow();
        sheets.holdBack(sheetId);
      };
      void run();
    },
    close,
    choose,
    showPage(page) {
      const { file } = now();
      if (file?.outcome !== 'pdf' || page < 1 || page > file.pages) return;
      // Another page can have other layers.
      void look(page, null);
    },
    setLayer(id, isOn) {
      const { layersOff, page } = now();
      const others = layersOff.filter((each) => each !== id);
      const next = isOn ? others : [...others, id];
      store.setState({ layersOff: next });
      void look(page, next);
    },
    set(next) {
      store.setState(next);
    },
    async prepare() {
      const { file } = now();
      if (file === null) return;
      const ready = await ask<PreparedSheet>('preparing', () => api.prepare(drawing()));
      if (ready === null) return;
      const { sheet: before } = now();
      const isSame =
        before?.widthPx === ready.widthPx && before.heightPx === ready.heightPx && past.length > 0;
      // After a look back at the file the points are still there.
      if (!isSame) placeAsStated(ready);
      store.setState({ step: 'place', sheet: ready });
    },
    back() {
      if (now().work === null) store.setState({ step: 'file', fault: null });
      else stop();
    },
    stop,
    setGrid(grid) {
      store.setState({ grid });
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
      change({ points: now().points.filter((point) => point.id !== id) });
    },
    takePoints(points) {
      change({ points: points.slice(0, MOST_POINTS) });
    },
    setMargin(margin) {
      change({ margin }, margin === null ? null : 'margin');
    },
    undo() {
      const last = past.at(-1);
      if (last === undefined) return;
      past = past.slice(0, -1);
      store.setState({ ...last.before, canUndo: past.length > 0 });
      judgeNow();
    },
    async build() {
      const pack = packNow();
      const { sheet, words, margin, isWhiteClear, replaces, isByFile, grid, paper } = now();
      const { points, judged } = now();
      if (pack === null || sheet === null) return;
      const own = sheet.own?.by === 'file' && isByFile ? sheet.own : null;
      if (own === null && judged.placement === null) return;
      const on = gridOf(grid);
      const placed: MapSheet['placed'] =
        own === null
          ? {
              by: 'points',
              grid: grid.id,
              utmZone: on.utmZone,
              paper,
              points: points.flatMap((point) => savedPoint(point, on) ?? []),
              offMm: Math.ceil(judged.worstM * 1000),
            }
          : { by: 'file', crs: own.crs };
      const { mountId } = pack;
      const corners = margin?.map(([x, y]) => ({
        xMilli: Math.round(x * 1000),
        yMilli: Math.round(y * 1000),
      }));
      const built = await ask<Extract<Awaited<ReturnType<Sheets['build']>>, { ok: true }>['value']>(
        'building',
        () =>
          api.build({
            mountId,
            replaces,
            placed,
            isWhiteClear,
            margin: corners ?? null,
            name: words.name.trim(),
            source: words.source.trim(),
            marking: words.marking.trim(),
          }),
      );
      if (built?.outcome !== 'built') return;
      sheets.take(mountId, built.sheets, built.sheetId);
      close();
    },
  };
}
