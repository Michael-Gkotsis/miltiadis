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
import type { ItemId, PackManifest } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type {
  Api,
  BuildFailureCode,
  BuildStep,
  Compared,
  LibraryRoot,
  NewPack,
  NewPackFile,
  PackQuality,
} from '@/shared/api/index.ts';
import type { OpenPack } from '@/entities/terrain-pack/index.ts';
import { newestOnly } from '@/shared/lib/index.ts';
import { around, fitting, keptView, overlaps, type Box } from './area.ts';
import {
  answerInto,
  askingOf,
  boxOf,
  errorMm,
  finestOf,
  heightsOf,
  isDatum,
  likelyDatum,
  likelyErrorMm,
  nameFrom,
  NO_FILES,
  PICTURE_WIDTH,
  readInto,
  surfacesOf,
  usableOf,
  type Datum,
  type FilesModel,
  type FilesState,
  type HeightsRole,
  type Picture,
  type Source,
} from './files.ts';

/** What a pack of one quality costs. */
export interface Cost {
  readonly packBytes: number;
  /** Needed while it is built, the pack included. */
  readonly workBytes: number;
  readonly seconds: number;
}

/** What main says of a pack in the chosen area; `size` is `null` when no pack can have it. */
export interface Estimate {
  readonly size:
    | ({
        readonly utmZone: number;
        /** The files themselves, which the pack may keep too. */
        readonly originalBytes: number;
      } & Readonly<Record<PackQuality, Cost>>)
    | null;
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
  | { readonly kind: 'built'; readonly item: ItemId; readonly compared: Compared }
  | { readonly kind: 'failed'; readonly code: BuildFailureCode; readonly details: string };

export interface NewPackState extends FilesState {
  readonly isOpen: boolean;
  readonly step: 'files' | 'area' | 'build';
  /** What the planner said that a file with heights shows, by its number. */
  readonly roles: Readonly<Partial<Record<number, HeightsRole>>>;
  readonly name: string;
  readonly quality: PackQuality;
  /** Whether the pack keeps the files themselves. */
  readonly isKeepingFiles: boolean;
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
  /** Says what a file with heights shows. */
  readonly setRole: (id: number, role: HeightsRole) => void;
  readonly setQuality: (quality: PackQuality) => void;
  readonly setKeepingFiles: (isKeepingFiles: boolean) => void;
  readonly setName: (name: string) => void;
  readonly setDatum: (datum: Datum) => void;
  readonly setVerticalError: (text: string) => void;
  readonly setSource: (id: number, source: Source) => void;
  /** Moves the frame; with `isDone` main is asked what a pack of it would be. */
  readonly setArea: (area: Box, isDone: boolean) => void;
  /** Asks main for a library folder to put the pack into. */
  readonly chooseFolder: () => Promise<void>;
  readonly build: () => Promise<void>;
  /** Shows the answers for a smaller pack, called `name`, of the files that the open pack `from` kept. */
  readonly showSmaller: (from: OpenPack, name: string) => Promise<void>;
  /** Goes from a finished pack to the answers for a smaller one of the same files, called `name`. */
  readonly toSmaller: (name: string) => void;
  /** Stops the build; nothing of it stays. */
  readonly stop: () => Promise<void>;
  /** Follows the progress that main tells; returns the stop. */
  readonly connect: () => () => void;
}

export interface NewPackDeps {
  readonly api: Pick<Api, 'library'> & { readonly newPack: NewPack };
  /** Milliseconds of a clock that only goes forward. */
  readonly now: () => number;
}

/** The files without those that only show what stands on the ground. */
export function groundOf({ files, roles }: Pick<NewPackState, 'files' | 'roles'>): NewPackFile[] {
  const surfaces = surfacesOf(files, roles);
  return files.filter(({ id }) => !surfaces.has(id));
}

/** What a pack as it is chosen now costs, the kept files included; `null` while it is not known. */
export function costOf({ estimate, quality, isKeepingFiles }: NewPackState): Cost | null {
  const size = estimate?.size ?? null;
  if (size === null) return null;
  const { packBytes, workBytes, seconds } = size[quality];
  const kept = isKeepingFiles ? size.originalBytes : 0;
  return { packBytes: packBytes + kept, workBytes: workBytes + kept, seconds };
}

/** Whether there are heights, and no file that waits for an answer. */
export const canGoOn = ({ files, reading }: NewPackState): boolean =>
  reading === null && heightsOf(files).length > 0 && askingOf(files).length === 0;

/** What the area step starts with, for the ground files that were not there yet when it was last shown. */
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

/** The answers with which a pack was made that kept its files, as far as its manifest has them. */
function answersOf({ extentE7, originals, analysisGrid }: PackManifest): Partial<NewPackState> {
  const { minLonE7, minLatE7, maxLonE7, maxLatE7 } = extentE7;
  const area: Box = [minLonE7 / 1e7, minLatE7 / 1e7, maxLonE7 / 1e7, maxLatE7 / 1e7];
  const datum = originals.flatMap(({ said }) => said?.verticalDatum ?? [])[0];
  const own = analysisGrid?.layers.find(({ key }) => key === 'elevation')?.verticalErrorMm ?? null;
  return {
    ...{ area, view: keptView(null, area, area) },
    ...(datum !== undefined && isDatum(datum) ? { datum } : {}),
    ...(own === null ? {} : { verticalError: String(own / 1000) }),
  };
}

const START: NewPackState = {
  isOpen: false,
  step: 'files',
  ...NO_FILES,
  roles: {},
  name: '',
  quality: 'exact',
  isKeepingFiles: true,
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
  /** The files that are used now, with where they lie and which of them are the ground. */
  const usedNow = (): string =>
    JSON.stringify([
      usableOf(get().files).map(({ id, box }) => [id, box]),
      heightsOf(groundOf(get())).map(({ id }) => id),
    ]);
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

  const read = (call: () => ReturnType<NewPack['chooseFiles']>): Promise<void> =>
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
    answer: (id, change) => answerInto(api, 'pack', [id, change], get, set, () => round),
    remove(id) {
      set({ files: get().files.filter((file) => file.id !== id) });
    },
    toArea() {
      const used = usedNow();
      const isNew = used !== filledFor;
      filledFor = used;
      set({ step: 'area', ...(isNew ? prefilled(groundOf(get())) : {}) });
      look(isNew);
    },
    back() {
      const { step } = get();
      set(step === 'build' ? { step: 'area', build: null } : { step: 'files' });
      if (step === 'build') look(false);
    },
    setRole(id, role) {
      set({ roles: { ...get().roles, [id]: role } });
    },
    setQuality(quality) {
      set({ quality });
    },
    setKeepingFiles(isKeepingFiles) {
      set({ isKeepingFiles });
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
      const { area, name, datum, files, quality, isKeepingFiles, roles } = state;
      const verticalErrorMm = errorMm(state.verticalError);
      if (area === null || verticalErrorMm === null || !canBuild(state)) return;
      if (state.build?.kind === 'running') return;
      const mine = round;
      const surfaces = surfacesOf(files, roles);
      set({ step: 'build', build: { kind: 'running', startedMs: now(), steps: [] } });
      const reply = await api.newPack.build({
        name: name.trim(),
        area: [...area],
        files: usableOf(files).map(({ id, source }) => ({
          ...{ id, source },
          isSurface: surfaces.has(id),
        })),
        verticalDatum: datum,
        verticalErrorMm,
        isPublishedError: heightsOf(groundOf(state))[0]?.verticalErrorMm === verticalErrorMm,
        ...{ quality, isKeepingFiles },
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
        const { item, compared } = reply.value;
        set({ build: { kind: 'built', item, compared } });
      } else {
        const { code, details } = reply.value;
        set({ build: { kind: 'failed', code, details } });
      }
    },
    async showSmaller({ mountId, manifest }, name) {
      const { build, reading } = get();
      // One pack is built at a time: the dialog shows how that one stands.
      if (build?.kind === 'running' || reading !== null) {
        set({ isOpen: true });
        return;
      }
      round += 1;
      const mine = round;
      set({ ...START, root: get().root, isOpen: true, reading: { done: 0, total: 0 } });
      const reply = await api.newPack.addKept(mountId);
      if (mine !== round) return;
      set({ reading: null });
      if (!reply.ok) {
        const isMissing = reply.error.code === 'new-pack.tools-missing';
        set({ readFailure: isMissing ? 'tools-missing' : 'failed' });
        return;
      }
      const kept = reply.value.files;
      set({
        files: kept.map(({ file }) => file),
        answers: Object.fromEntries(
          kept.map(({ file, crs, shapes }) => [file.id, { crs, shapes }]),
        ),
        roles: Object.fromEntries(
          kept.map(({ file, isSurface }) => [file.id, isSurface ? 'surface' : 'ground']),
        ),
      });
      if (!canGoOn(get())) return;
      set({
        step: 'area',
        ...answersOf(manifest),
        name,
        quality: 'smaller',
        isKeepingFiles: false,
      });
      filledFor = usedNow();
      look(true);
    },
    toSmaller(name) {
      set({ step: 'area', build: null, quality: 'smaller', isKeepingFiles: false, name });
      look(false);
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
