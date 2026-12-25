/**
 * Making a terrain pack from a planner's own files: the files, the area and details, the build
 * (M2 plan 1.6, T26).
 *
 * @remarks
 * Owns: the state of the dialog and its three steps, what is filled in beforehand, and the calls to main.
 * Does not own: the list of files (`files.ts`), reading them, the estimate or the build (main), opening the finished pack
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
import {
  boxOf,
  errorMm,
  finestOf,
  heightsOf,
  likelyDatum,
  likelyErrorMm,
  nameFrom,
  NO_FILES,
  PICTURE_WIDTH,
  readInto,
  usableOf,
  type Datum,
  type FilesModel,
  type FilesState,
  type Picture,
  type Source,
} from './files.ts';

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

export interface NewPackState extends FilesState {
  readonly isOpen: boolean;
  readonly step: 'files' | 'area' | 'build';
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

export interface NewPackModel extends FilesModel {
  readonly store: StoreApi<NewPackState>;
  /** Shows the dialog where it was left. */
  readonly show: () => void;
  /** Closes the dialog; files, answers and a build that runs stay. */
  readonly hide: () => void;
  /** Stops everything, forgets the files and closes the dialog. */
  readonly discard: () => Promise<void>;
  /** Takes files that were dropped on the window and shows the dialog. */
  readonly takeDropped: (files: readonly File[]) => void;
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

/** What the area step starts with, for files that were not there yet when it was last shown. */
function prefilled(files: readonly NewPackFile[]): Partial<NewPackState> {
  const [finest] = heightsOf(files);
  const everything = around(heightsOf(files).map(boxOf));
  const whole = around(finestOf(files).map(boxOf));
  if (finest === undefined || everything === null || whole === null) return {};
  const mm = finest.verticalErrorMm ?? likelyErrorMm(finest.cellMm);
  return {
    name: nameFrom(finest.name),
    datum: likelyDatum(finest),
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
  ...NO_FILES,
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
      purpose: 'pack',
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

  const read = (call: () => ReturnType<Api['newPack']['chooseFiles']>): Promise<void> =>
    get().step === 'files' ? readInto(call, get, set, () => round) : Promise.resolve();

  async function discard(): Promise<void> {
    round += 1;
    filledFor = '';
    // The folder is kept: the next pack most likely goes there too.
    set({ ...START, root: get().root });
    await api.newPack.cancel('pack', true);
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
    chooseFiles: () => read(() => api.newPack.chooseFiles('pack')),
    takeDropped(files) {
      set({ isOpen: true, ...(get().step === 'area' ? { step: 'files' } : {}) });
      void read(() => api.newPack.addDropped('pack', files));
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
      await api.newPack.cancel('pack', false);
    },
    connect: () =>
      api.newPack.onProgress('pack', (progress) => {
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
