/**
 * The window "Import map sheet": from the file to the finished sheet (M15-T07).
 *
 * @remarks
 * Owns: `createPlacing`: the steps and what each of them knows, what is under way, and why something did not
 * work.
 * Does not own: reading, drawing and building (main), the points with their undo (`placed-points.ts`), the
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
  gridOf,
  judge,
  pointOf,
  savedPoint,
  type GridChoice,
} from '../lib/sheet-points.ts';
import type { MapSheets, SheetWords } from './map-sheets.ts';
import {
  createPlacedPoints,
  UNPLACED,
  type PlacedPoints,
  type PointActions,
} from './placed-points.ts';

/** What is under way. */
export type PlacingWork = 'reading' | 'looking' | 'preparing' | 'building';
export type ChosenFile = Extract<ChosenSheet, { outcome: 'pdf' | 'picture' }>;

export interface PlacingState extends PlacedPoints {
  readonly isOpen: boolean;
  readonly step: 'file' | 'place';
  readonly work: PlacingWork | null;
  readonly fault: Pick<RefusedSheet, 'reason' | 'details'> | null;
  /** A drawing that its program saves as PDF first. */
  readonly saveFirst: Extract<ChosenSheet, { outcome: 'save-first' }> | null;
  readonly file: ChosenFile | null;
  readonly page: number;
  /** The page that `sheet` is a drawing of, on which the points stand. */
  readonly placedPage: number;
  /** The page as it is shown; null until it is drawn, and for a picture. */
  readonly look: SheetPage | null;
  readonly layersOff: readonly string[];
  readonly dpi: number;
  readonly words: SheetWords;
  readonly isWhiteClear: boolean;
  /** The sheet that is placed anew; null for a new one. */
  readonly replaces: string | null;
}

export interface Placing extends PointActions {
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
      placedPage: 1,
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
  const points = createPlacedPoints(store);

  /** The number of the last request. */
  let asked = 0;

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
    points.forget();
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
      points.forget();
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
          placedPage: file.page ?? 1,
          dpi: file.dpi ?? FIRST_DPI,
          layersOff: file.layersOff,
        });
        const ready = await ask<PreparedSheet>('preparing', () =>
          api.prepare(pack.mountId, drawing()),
        );
        if (ready === null) return;
        points.placeAsStated(ready);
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
          const known = placed.points.map((point) => pointOf(point, gridOf(grid)));
          store.setState({ grid, paper: placed.paper, points: known });
        }
        points.judge();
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
      const pack = packNow();
      if (file === null || pack === null) return;
      const ready = await ask<PreparedSheet>('preparing', () =>
        api.prepare(pack.mountId, drawing()),
      );
      if (ready === null) return;
      const { sheet: before, page, placedPage, doubts } = now();
      // After a look back at the file the points are still there, also on a sharper drawing of the page.
      // On another page they would stand at places that mean nothing there.
      const isSameSize = before?.widthPx === ready.widthPx && before.heightPx === ready.heightPx;
      // Points of a file that names no size may be in the pixels of either drawing: it has to be opened again.
      const isLost = page !== placedPage || (!isSameSize && doubts.includes('size'));
      if (before === null || isLost) points.placeAsStated(ready);
      else if (!isSameSize) {
        points.scale([ready.widthPx / before.widthPx, ready.heightPx / before.heightPx]);
      }
      store.setState({ step: 'place', sheet: ready, placedPage: page });
    },
    back() {
      const { work, file, look: shown, page, layersOff } = now();
      if (work !== null) {
        stop();
        return;
      }
      store.setState({ step: 'file', fault: null });
      // A sheet that is placed anew came here without its page being shown.
      if (file?.outcome === 'pdf' && shown === null) void look(page, layersOff);
    },
    stop,
    ...points.actions,
    async build() {
      const pack = packNow();
      const { sheet, words, margin, isWhiteClear, replaces, isByFile, grid, paper } = now();
      const { points: all, judged } = now();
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
              points: all.flatMap((point) => savedPoint(point, on) ?? []),
              offMm: Math.ceil(judged.fitsM * 1000),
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
