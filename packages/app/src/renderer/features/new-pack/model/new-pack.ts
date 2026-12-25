/**
 * Making a terrain pack from a planner's own files: the files, the area and details, the build
 * (M2 plan 1.6, T26).
 *
 * @remarks
 * Owns: the state of the dialog and its three steps, what is filled in beforehand, and the calls to main.
 * Does not own: reading files, the estimate or the build (main), opening the finished pack
 * (`features/open-pack`) or showing anything (`../ui/`).
 * Runs in: Electron renderer.
 *
 * INVARIANT: a build belongs to the model and not to the dialog: closing the dialog leaves it running, and
 * the dialog shows it when it is opened again.
 */
import type { ItemId } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type {
  Api,
  BuildFailureCode,
  BuildStep,
  LibraryRoot,
  NewPackFile,
} from '@/shared/api/index.ts';
import { newestOnly } from '@/shared/lib/index.ts';
import { around, fitting, keptView, overlaps, type Box } from './area.ts';

/** A file that a pack can use. */
export type UsableFile = Exclude<NewPackFile, { kind: 'unusable' }>;
/** A file with heights. */
export type HeightsFile = Extract<NewPackFile, { kind: 'heights' }>;
/** What is said about the origin of a file. */
export type Source = UsableFile['source'];

/** From where heights are measured, as a manifest writes it; the choices for a file that does not say. */
export const DATUMS = [
  'EPSG:5714',
  'EPSG:5716',
  'EPSG:3855',
  'EPSG:5773',
  'EPSG:5621',
  'WGS84-ellipsoid',
] as const;
/** One of the offered references. */
export type Datum = (typeof DATUMS)[number];

/** What main puts for a file whose licence is not known. */
const NOT_STATED = 'Not stated';

/** The picture's width in pixels. */
const PICTURE_WIDTH = 960;

/** The picture of the heights, and the ground it shows. */
export interface Picture {
  readonly view: Box;
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8Array;
}

/** What main says of a pack in the chosen area; `size` is `null` when no pack can have it. */
export interface Estimate {
  readonly size: {
    readonly utmZone: number;
    readonly packBytes: number;
    /** Needed while it is built, the pack included. */
    readonly workBytes: number;
    readonly seconds: number;
  } | null;
  readonly freeBytes: number;
}

/** One build, from the press on "Build pack" on. Times are milliseconds of `now`. */
export type Build =
  | {
      readonly kind: 'running';
      readonly startedMs: number;
      /** When each step began, in their order; the last one is under way. */
      readonly steps: readonly { readonly step: BuildStep; readonly sinceMs: number }[];
    }
  | { readonly kind: 'built'; readonly item: ItemId }
  | { readonly kind: 'failed'; readonly code: BuildFailureCode; readonly details: string };

export interface NewPackState {
  readonly isOpen: boolean;
  readonly step: 'files' | 'area' | 'build';
  /** In the order they were added. */
  readonly files: readonly NewPackFile[];
  /** How far main is with reading; `null` while it reads none. */
  readonly reading: { readonly done: number; readonly total: number } | null;
  /** The last files could not be read at all. */
  readonly readFailure: 'tools-missing' | 'failed' | null;
  readonly name: string;
  readonly datum: Datum;
  /** The vertical error in metres, as it is typed. */
  readonly verticalError: string;
  readonly view: Box | null;
  readonly area: Box | null;
  readonly picture: Picture | null;
  /** Of the area as it was last asked; `null` until the first answer. */
  readonly estimate: Estimate | null;
  /** The library folder that the pack goes into; `null` is the application's own. */
  readonly root: LibraryRoot | null;
  readonly build: Build | null;
}

export interface NewPackModel {
  readonly store: StoreApi<NewPackState>;
  /** Shows the dialog where it was left. */
  readonly show: () => void;
  /** Closes the dialog; files, answers and a build that runs stay. */
  readonly hide: () => void;
  /** Stops everything, forgets the files and closes the dialog. */
  readonly discard: () => Promise<void>;
  readonly chooseFiles: () => Promise<void>;
  /** Takes files that were dropped on the window and shows the dialog. */
  readonly takeDropped: (files: readonly File[]) => void;
  readonly remove: (id: number) => void;
  /** Goes on from the files to the area. */
  readonly toArea: () => void;
  readonly back: () => void;
  readonly setName: (name: string) => void;
  readonly setDatum: (datum: Datum) => void;
  readonly setVerticalError: (text: string) => void;
  readonly setSource: (id: number, source: Source) => void;
  /** Moves the frame; with `isDone` main is asked what a pack of it would be. */
  readonly setArea: (area: Box, isDone: boolean) => void;
  /** Asks main for a library folder to put the pack into. */
  readonly chooseFolder: () => Promise<void>;
  readonly build: () => Promise<void>;
  /** Stops the build; nothing of it stays. */
  readonly stop: () => Promise<void>;
  /** Follows the progress that main tells; returns the stop. */
  readonly connect: () => () => void;
}

export interface NewPackDeps {
  readonly api: Pick<Api, 'newPack' | 'library'>;
  /** Milliseconds of a clock that only goes forward. */
  readonly now: () => number;
}

/** The files that a pack can use. */
export const usableOf = (files: readonly NewPackFile[]): UsableFile[] =>
  files.filter((file): file is UsableFile => file.kind !== 'unusable');

/** The files with heights, the finest first. */
export const heightsOf = (files: readonly NewPackFile[]): HeightsFile[] =>
  files
    .filter((file): file is HeightsFile => file.kind === 'heights')
    .sort((a, b) => a.cellMm - b.cellMm);

/** The files with the finest cells. */
export function finestOf(files: readonly NewPackFile[]): HeightsFile[] {
  const heights = heightsOf(files);
  return heights.filter(({ cellMm }) => cellMm === heights[0]?.cellMm);
}

const boxOf = ({ box }: UsableFile): Box => box;

/** The files whose licence nobody stated yet. */
export const unstatedOf = (files: readonly NewPackFile[]): UsableFile[] =>
  usableOf(files).filter(({ source }) => ['', NOT_STATED].includes(source.licence.trim()));

/** The typed error in whole millimetres; `null` when it is none that a pack can have. */
export function errorMm(text: string): number | null {
  const typed = text.trim().replace(',', '.');
  if (!/^\d+(\.\d*)?$|^\.\d+$/.test(typed)) return null;
  const mm = Math.round(Number(typed) * 1000);
  return mm >= 1 && mm <= 100_000 ? mm : null;
}

/**
 * What is filled in for the error of heights with these cells when the publisher states none, in
 * millimetres: a rough figure for laser scans, for heights from photographs and for the world-wide ones
 * of 30 m. The planner sees it before the build and can change it.
 */
function likelyErrorMm(cellMm: number): number {
  if (cellMm <= 2000) return 500;
  return cellMm <= 10_000 ? 2000 : 4000;
}

/** `kria_north_1m.zip › dem.tif` becomes `kria north 1m`. */
function nameFrom(fileName: string): string {
  const [first = ''] = fileName.split(' › ');
  return first
    .replace(/(\.[a-z0-9]{1,5}){1,2}$/i, '')
    .replace(/[_\s]+/g, ' ')
    .trim()
    .slice(0, 100);
}

/** What the area step starts with, for files that were not there yet when it was last shown. */
function prefilled(files: readonly NewPackFile[]): Partial<NewPackState> {
  const [finest] = heightsOf(files);
  const everything = around(heightsOf(files).map(boxOf));
  const whole = around(finestOf(files).map(boxOf));
  if (finest === undefined || everything === null || whole === null) return {};
  const mm = finest.verticalErrorMm ?? likelyErrorMm(finest.cellMm);
  return {
    name: nameFrom(finest.name),
    datum: finest.crs.includes('Greek Grid') ? 'EPSG:5716' : 'EPSG:5714',
    verticalError: String(mm / 1000),
    view: keptView(null, fitting(whole), everything),
    area: fitting(whole),
    picture: null,
    estimate: null,
  };
}

const START: NewPackState = {
  isOpen: false,
  step: 'files',
  files: [],
  reading: null,
  readFailure: null,
  name: '',
  datum: 'EPSG:5714',
  verticalError: '',
  view: null,
  area: null,
  picture: null,
  estimate: null,
  root: null,
  build: null,
};

/** Whether everything that a build needs is there. */
export function canBuild(state: NewPackState): boolean {
  const { name, area, estimate } = state;
  if (name.trim() === '' || area === null || errorMm(state.verticalError) === null) return false;
  return estimate !== null && estimate.size !== null;
}

/** Whether the area holds heights of any file. */
export const hasHeights = ({ files, area }: NewPackState): boolean =>
  area !== null && heightsOf(files).some(({ box }) => overlaps(box, area));

/** Makes the one model of the application. */
export function createNewPack({ api, now }: NewPackDeps): NewPackModel {
  const store = createStore<NewPackState>()(() => START);
  const get = store.getState;
  const set = (change: Partial<NewPackState>): void => {
    store.setState(change);
  };
  /** The files that the answers of the area step were filled in for. */
  let filledFor = '';
  /** Raised by `discard`: an answer that comes after it is about nothing any more. */
  let round = 0;

  const look = newestOnly(async (wantsPicture: boolean) => {
    const { files, area, view, root, picture } = get();
    if (area === null || view === null) return;
    const mine = round;
    const box: [number, number, number, number] = [...view];
    const reply = await api.newPack.preview({
      files: usableOf(files).map(({ id }) => id),
      area: [...area],
      rootId: root?.id ?? null,
      picture: wantsPicture || picture === null ? { box, width: PICTURE_WIDTH } : null,
    });
    if (mine !== round || !reply.ok) return;
    const { size, freeBytes, picture: drawn } = reply.value;
    set({
      estimate: { size, freeBytes },
      ...(drawn === null ? {} : { picture: { view, ...drawn } }),
    });
  });

  async function read(call: () => ReturnType<Api['newPack']['chooseFiles']>): Promise<void> {
    if (get().reading !== null || get().step !== 'files') return;
    const mine = round;
    set({ reading: { done: 0, total: 0 }, readFailure: null });
    const reply = await call();
    if (mine !== round) return;
    set({ reading: null });
    if (reply.ok) {
      const { files } = get();
      const known = new Set(files.map(({ id }) => id));
      set({ files: [...files, ...reply.value.files.filter(({ id }) => !known.has(id))] });
    } else if (reply.error.code !== 'user.cancelled') {
      set({
        readFailure: reply.error.code === 'new-pack.tools-missing' ? 'tools-missing' : 'failed',
      });
    }
  }

  async function discard(): Promise<void> {
    round += 1;
    filledFor = '';
    // The folder is kept: the next pack most likely goes there too.
    set({ ...START, root: get().root });
    await api.newPack.cancel(true);
  }

  return {
    store,
    show() {
      set({ isOpen: true });
    },
    hide() {
      // A pack that is finished has nothing left to come back to.
      if (get().build?.kind === 'built') void discard();
      else set({ isOpen: false });
    },
    discard,
    chooseFiles: () => read(() => api.newPack.chooseFiles()),
    takeDropped(files) {
      set({ isOpen: true, ...(get().step === 'area' ? { step: 'files' } : {}) });
      void read(() => api.newPack.addDropped(files));
    },
    remove(id) {
      set({ files: get().files.filter((file) => file.id !== id) });
    },
    toArea() {
      const { files } = get();
      const used = usableOf(files)
        .map(({ id }) => id)
        .join(' ');
      const isNew = used !== filledFor;
      filledFor = used;
      set({ step: 'area', ...(isNew ? prefilled(files) : {}) });
      look(isNew);
    },
    back() {
      const { step } = get();
      set(step === 'build' ? { step: 'area', build: null } : { step: 'files' });
      if (step === 'build') look(false);
    },
    setName(name) {
      set({ name });
    },
    setDatum(datum) {
      set({ datum });
    },
    setVerticalError(verticalError) {
      set({ verticalError });
    },
    setSource(id, source) {
      const files = get().files.map((file) =>
        file.id === id && file.kind !== 'unusable' ? { ...file, source } : file,
      );
      set({ files });
    },
    setArea(area, isDone) {
      set({ area });
      if (!isDone) return;
      const everything = around(heightsOf(get().files).map(boxOf));
      const view = everything === null ? get().view : keptView(get().view, area, everything);
      const isMoved = view !== get().view;
      if (isMoved) set({ view, picture: null });
      look(isMoved);
    },
    async chooseFolder() {
      const reply = await api.library.addRoot();
      if (!reply.ok) return;
      set({ root: reply.value.root });
      look(false);
    },
    async build() {
      const state = get();
      const { area, name, datum, files } = state;
      const verticalErrorMm = errorMm(state.verticalError);
      if (area === null || verticalErrorMm === null || !canBuild(state)) return;
      if (state.build?.kind === 'running') return;
      const mine = round;
      set({ step: 'build', build: { kind: 'running', startedMs: now(), steps: [] } });
      const reply = await api.newPack.build({
        name: name.trim(),
        area: [...area],
        files: usableOf(files).map(({ id, source }) => ({ id, source })),
        verticalDatum: datum,
        verticalErrorMm,
        isPublishedError: heightsOf(files)[0]?.verticalErrorMm === verticalErrorMm,
        rootId: state.root?.id ?? null,
      });
      if (mine !== round) return;
      if (!reply.ok) {
        const { code } = reply.error;
        // A stopped build goes back to the answers.
        if (code === 'user.cancelled') set({ step: 'area', build: null });
        else {
          const failure = code === 'new-pack.tools-missing' ? 'tools-missing' : 'failed';
          set({ build: { kind: 'failed', code: failure, details: code } });
        }
      } else if (reply.value.outcome === 'built') {
        set({ build: { kind: 'built', item: reply.value.item } });
      } else {
        const { code, details } = reply.value;
        set({ build: { kind: 'failed', code, details } });
      }
    },
    async stop() {
      await api.newPack.cancel(false);
    },
    connect: () =>
      api.newPack.onProgress((progress) => {
        const { reading, build } = get();
        if (progress.kind === 'reading') {
          const { done, total } = progress;
          if (reading !== null) set({ reading: { done, total } });
        } else if (build?.kind === 'running') {
          const step = { step: progress.step, sinceMs: now() };
          set({ build: { ...build, steps: [...build.steps, step] } });
        }
      }),
  };
}
