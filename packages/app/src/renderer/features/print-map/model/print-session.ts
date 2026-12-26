/**
 * The print window: its settings, moving and fitting the sheets, and the one job that saves or prints them
 * (`docs/plans/map-print.md` sections 1 and 5).
 *
 * @remarks
 * Pattern: a store outside React with the actions on it, as `features/manage-projects`.
 * Owns: whether the window is open, what it is set to, how far the job is and why it failed.
 * Does not own: the sheets on the ground (`../lib/print-plan.ts`), the pages (`print-pages.ts`), the PDF and
 * the printer (main) or anything on screen (`../ui/`).
 * Runs in: Electron renderer.
 *
 * INVARIANT: one job at a time, and its pages show the settings of the moment it began: while it runs,
 * nothing in the window can be changed. Whatever ends it, main forgets its pages.
 */
import { type PrintSettings, type ReferenceSystemId } from '@miltiadis/domain';
import type { i18n as I18n } from 'i18next';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { TITLE, type ProjectDocument } from '@/entities/map-project/index.ts';
import type { PackStore } from '@/entities/terrain-pack/index.ts';
import { MAX_PAGE_LENGTH, pictureName, type IpcError, type PagePrint } from '@/shared/api/index.ts';
import type { MapSettingsStore } from '@/shared/config/index.ts';
import {
  TooManyPacksError,
  type MapAdapter,
  type OverlayData,
  type SeenGround,
} from '@/shared/map-adapter/index.ts';
import {
  centreOf,
  fitted,
  groundsOf,
  movedCentre,
  planOf,
  savedCentre,
  type Place,
  type PrintPlan,
} from '../lib/print-plan.ts';
import type { ExplainedColors } from '../lib/printed-map.ts';
import { PRINT_PART } from './print-part.ts';
import { makePage, pageCountOf, type PrintSource } from './print-pages.ts';

/** What is done with the pages. */
export type PrintAction = 'pdf' | 'printer';

export interface PrintJob {
  readonly action: PrintAction;
  /** The page being made, from 1; one more than `pages` while main saves or prints. */
  readonly page: number;
  readonly pages: number;
}

/** Why the last job did not come about: the map could not be drawn, a page has too much on it, or main refused. */
export type PrintFailure = 'picture' | 'page-too-full' | IpcError['code'];

export interface PrintState {
  /** Null while the window is closed. */
  readonly settings: PrintSettings | null;
  readonly job: PrintJob | null;
  readonly failure: PrintFailure | null;
  /** UNITS: dots to an inch of the last pages, when the graphics card could not draw as many as wanted. */
  readonly coarseDpi: number | null;
  /** The last fitting found no scale that holds the area. */
  readonly isTooLarge: boolean;
}

export type SettingsChange = Partial<Omit<PrintSettings, 'kind' | 'schemaVersion'>>;

/** All of the view, only whether the ground is raised, or nothing of it. */
export type GivesBack = 'view' | 'relief' | 'nothing';

/** The names of the packs that the map cannot draw beside the others: on the sheets, and more on the overview. */
export interface LeftOut {
  readonly overview: readonly string[];
  readonly sheets: readonly string[];
}

export interface PrintSession {
  readonly store: StoreApi<PrintState>;
  readonly open: () => void;
  /** Closes the window; a job that runs is given up. */
  readonly close: () => void;
  readonly change: (change: SettingsChange) => void;
  /** Moves the sheets over the ground. `isDone` once a movement ends, which is then saved. */
  readonly move: (plan: PrintPlan, eastMm: number, northMm: number, isDone: boolean) => void;
  readonly fitDrawings: (i18n: I18n) => void;
  /** Fits the sheets to what the map showed when the window was opened. */
  readonly fitView: () => void;
  readonly hasDrawings: (i18n: I18n) => boolean;
  readonly run: (action: PrintAction, i18n: I18n) => Promise<void>;
  /** Gives up the job. */
  readonly stop: () => void;
  /** What would be printed now; null with no map or no pack. */
  readonly source: (i18n: I18n) => PrintSource | null;
  /**
   * Has the packs of these sheets drawn, for a preview. Resolves once they are on the map, with the function that
   * lets go of them.
   *
   * @throws `TooManyPacksError` when several sheets together need more packs than the map draws at once.
   */
  readonly cover: (plan: PrintPlan) => Promise<() => void>;
  /** Which packs these sheets would lack. */
  readonly leftOut: (plan: PrintPlan) => LeftOut;
  readonly system: () => ReferenceSystemId;
  /** What the map takes back when the window closes; another project or pack that came brought its own view. */
  readonly givesBack: () => GivesBack;
  /** Hears when colours on the ground have changed: some are worked out for the part in view. */
  readonly onAnalysis: (heard: () => void) => () => void;
}

export interface PrintDeps {
  readonly document: ProjectDocument;
  readonly packs: PackStore;
  readonly settings: MapSettingsStore;
  readonly print: PagePrint;
  readonly mapNow: () => MapAdapter | null;
  /** Whose data the map shows. */
  readonly creditsNow: () => readonly string[];
  /** The marking of what the map shows; null for none. */
  readonly markingNow: () => string | null;
  /** The drawings of the project, as `PrintSource` has them. */
  readonly drawings: (i18n: I18n, metresPerPx: number) => Readonly<Record<string, OverlayData>>;
  /** Has all packs of some ground drawn; resolves with the function that lets go of them. */
  readonly cover: (views: readonly SeenGround[]) => Promise<() => void>;
  /** The names of the packs of a view that `cover` has no room for. */
  readonly leftOut: (view: SeenGround) => readonly string[];
  /** What calculations are on the map, in colours. */
  readonly analysis: (map: MapAdapter) => {
    readonly explained: (i18n: I18n) => readonly ExplainedColors[];
    readonly subscribe: (heard: () => void) => () => void;
    readonly settled: () => Promise<void>;
  };
  /** Hears when another project was opened in the window. */
  readonly onOtherProject: (heard: () => void) => void;
}

const LONGEST_TITLE = 80;
/** UNITS: dots to an inch. */
const PRINT_DPI = [300, 200, 150] as const;
/** For the places of the drawings alone, on which the scale has no say. */
const ANY_SCALE = 1;

const FIRST: Omit<PrintSettings, 'centre' | 'title'> = {
  kind: 'map-print',
  schemaVersion: 1,
  paper: 'a4',
  turn: 'wide',
  scale: 25_000,
  across: 1,
  down: 1,
  drawings: true,
  lighterHills: false,
  signs: true,
};

function placesOf(data: Readonly<Record<string, OverlayData>>): Place[] {
  return Object.values(data).flatMap(({ features }) =>
    features.flatMap(({ geometry }): readonly Place[] => {
      if (geometry.type === 'Point') return [geometry.coordinates];
      return geometry.type === 'LineString' ? geometry.coordinates : geometry.coordinates.flat();
    }),
  );
}

/** Resolves when `signal` stops what is being done. */
const abortOf = (signal: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    signal.addEventListener('abort', () => {
      resolve();
    });
  });

export function createPrintSession(deps: PrintDeps): PrintSession {
  const { document, packs, settings: mapSettings, print, mapNow, drawings, analysis } = deps;
  const { creditsNow, markingNow } = deps;
  const store = createStore<PrintState>()(() => ({
    settings: null,
    job: null,
    failure: null,
    coarseDpi: null,
    isTooLarge: false,
  }));
  /** The corners of what the map showed when the window opened. */
  let view: readonly Place[] = [];
  let running: AbortController | null = null;
  let gives: GivesBack = 'view';

  const system = (): ReferenceSystemId => mapSettings.store.getState().system;
  const keep = (settings: PrintSettings): void => {
    store.setState({ settings, failure: null, coarseDpi: null, isTooLarge: false });
    document.note(PRINT_PART, () => settings);
  };
  const fitTo = (places: readonly Place[]): void => {
    const { settings } = store.getState();
    if (settings === null) return;
    const next = fitted(settings, system(), places);
    if (next === null) store.setState({ isTooLarge: true });
    else keep(next);
  };
  const stop = (): void => {
    running?.abort();
  };

  const close = (): void => {
    stop();
    store.setState({ settings: null, failure: null, coarseDpi: null, isTooLarge: false });
  };
  // What is set here belongs to the project and the ground that it was opened over.
  const overtaken = (left: GivesBack): void => {
    if (store.getState().settings === null) return;
    gives = left;
    close();
  };
  deps.onOtherProject(() => {
    overtaken('nothing');
  });
  packs.store.subscribe(({ pack, patches }, before) => {
    if (pack !== before.pack) overtaken('relief');
    // Better heights change slopes and sources: a job would mix the sheets of before and after.
    else if (patches !== before.patches) overtaken('view');
  });

  const credits = (): string => creditsNow().join(' · ');
  const source = (i18n: I18n): PrintSource | null => {
    const map = mapNow();
    const { pack } = packs.store.getState();
    if (map === null || pack === null) return null;
    return {
      credits: credits(),
      map,
      pack,
      system: system(),
      marking: markingNow(),
      drawings: (metresPerPx) => drawings(i18n, metresPerPx),
      analysis: analysis(map).explained(i18n),
      t: i18n.getFixedT(null, 'print-map'),
      locale: i18n.language,
    };
  };

  /**
   * Hands every page to main and has them saved or printed; the code of a refusal, or null. `ready` has the packs
   * of a page drawn.
   */
  async function send(
    action: PrintAction,
    from: PrintSource,
    settings: PrintSettings,
    plan: PrintPlan,
    signal: AbortSignal,
    ready: (page: number) => Promise<void>,
  ): Promise<PrintFailure | null> {
    const { paper, turn } = settings;
    const title = settings.title === '' ? from.pack.manifest.name : settings.title;
    const language = from.locale === 'el' ? 'el' : 'en';
    const begun = await print.begin({ paper, turn, title, language });
    if (!begun.ok) return begun.error.code;
    const { job } = begun.value;
    const giveUp = (): void => void print.cancel(job);
    signal.addEventListener('abort', giveUp);
    try {
      const pages = pageCountOf(plan);
      for (let page = 1; page <= pages; page += 1) {
        store.setState({ job: { action, page, pages } });
        await ready(page);
        // The packs may be others than on the page before, and so may be those who made them.
        const made = await makePage({ ...from, credits: credits() }, settings, plan, page, {
          dpi: PRINT_DPI,
          hrefs: (pictures) => pictures.map((_, i) => pictureName(page, i + 1)),
          signal,
        });
        if (made.dpi < PRINT_DPI[0]) store.setState({ coarseDpi: made.dpi });
        const pictures = await Promise.all(made.pictures.map((blob) => blob.bytes()));
        signal.throwIfAborted();
        // Each point of a line is written out, so a recorded track of days can be more than main takes.
        if (made.svg.length > MAX_PAGE_LENGTH) return 'page-too-full';
        const added = await print.addPage({ job, page, svg: made.svg, pictures });
        if (!added.ok) return added.error.code;
      }
      store.setState({ job: { action, page: pages + 1, pages } });
      const done = await (action === 'pdf' ? print.savePdf(job, title) : print.send(job));
      return done.ok ? null : done.error.code;
    } finally {
      signal.removeEventListener('abort', giveUp);
      giveUp();
    }
  }

  return {
    store,
    system,
    source,
    stop,
    close,
    givesBack: () => gives,
    cover: (plan) => deps.cover(groundsOf(plan)),
    leftOut(plan) {
      const pages = groundsOf(plan).map(deps.leftOut);
      const overview = pages.length > 1 ? pages.shift() : [];
      const sheets = [...new Set(pages.flat())];
      return { overview: (overview ?? []).filter((name) => !sheets.includes(name)), sheets };
    },
    onAnalysis(heard) {
      const map = mapNow();
      return map === null ? () => undefined : analysis(map).subscribe(heard);
    },
    open() {
      const map = mapNow();
      const { pack } = packs.store.getState();
      if (map === null || pack === null || store.getState().settings !== null) return;
      gives = 'view';
      const { west, south, east, north } = map.camera.view();
      view = [
        [west, south],
        [west, north],
        [east, south],
        [east, north],
      ];
      const { center } = map.camera.pose();
      const saved = document.get(PRINT_PART);
      const at = saved && centreOf(saved);
      // The sheets come back to where they were, unless the planner has gone to another place since.
      const isInView =
        at !== null &&
        at.lonDeg > west &&
        at.lonDeg < east &&
        at.latDeg > south &&
        at.latDeg < north;
      const name = document.get(TITLE).name;
      const first = {
        ...FIRST,
        title: (name === '' ? pack.manifest.name : name).slice(0, LONGEST_TITLE),
      };
      keep({
        ...(saved ?? first),
        centre: saved !== null && isInView ? saved.centre : savedCentre(center),
      });
    },
    change(change) {
      const { settings, job } = store.getState();
      if (settings === null || job !== null) return;
      const next = { ...settings, ...change };
      keep({ ...next, title: next.title.slice(0, LONGEST_TITLE) });
    },
    move(plan, eastMm, northMm, isDone) {
      const { settings, job } = store.getState();
      const centre = movedCentre(plan, eastMm, northMm);
      if (settings === null || job !== null || centre === null) return;
      const next = { ...settings, centre: savedCentre(centre) };
      if (planOf(next, system()) === null) return;
      if (isDone) keep(next);
      else store.setState({ settings: next });
    },
    fitDrawings(i18n) {
      fitTo(placesOf(drawings(i18n, ANY_SCALE)));
    },
    fitView() {
      fitTo(view);
    },
    hasDrawings: (i18n) => placesOf(drawings(i18n, ANY_SCALE)).length > 0,
    async run(action, i18n) {
      const { settings, job } = store.getState();
      const map = mapNow();
      const plan = settings && planOf(settings, system());
      if (settings === null || plan === null || map === null || job !== null) return;
      const own = new AbortController();
      running = own;
      store.setState({
        job: { action, page: 1, pages: pageCountOf(plan) },
        failure: null,
        coarseDpi: null,
      });
      let failure: PrintFailure | null;
      const held: (() => void)[] = [];
      const letGo = (): void => {
        for (const each of held.splice(0)) each();
      };
      const cover = async (views: readonly SeenGround[]): Promise<void> => {
        letGo();
        held.push(await deps.cover(views));
        own.signal.throwIfAborted();
      };
      try {
        // Slopes are worked out for the ground of the sheets, which may have moved a moment ago.
        await Promise.race([analysis(map).settled(), abortOf(own.signal)]);
        own.signal.throwIfAborted();
        const views = groundsOf(plan);
        // All sheets together where the map has room for their packs, else those of one page after the other.
        const isTogether = await cover(views).then(
          () => true,
          (error: unknown) => {
            own.signal.throwIfAborted();
            if (error instanceof TooManyPacksError) return false;
            throw error;
          },
        );
        const ready = (page: number): Promise<void> =>
          isTogether ? Promise.resolve() : cover(views.slice(page - 1, page));
        const from = source(i18n);
        if (from === null) throw new Error('print: the pack is gone');
        failure = await send(action, from, settings, plan, own.signal, ready);
      } catch {
        failure = 'picture';
      }
      letGo();
      running = null;
      const isWanted = own.signal.aborted || failure === 'user.cancelled';
      store.setState({ job: null, failure: isWanted ? null : failure });
    },
  };
}
