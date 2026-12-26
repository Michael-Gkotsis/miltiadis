/**
 * Making a terrain pack from a planner's own files: the files, the area and details, the build
 * (M2 plan 1.6, T26).
 *
 * @remarks
 * Owns: the state of the dialog and its three steps, what is filled in beforehand, and the calls to main.
 * Does not own: the list of files (`files.ts`), a smaller copy of a pack (`smaller-copy.ts`), reading files, the
 * estimate or the build (main), opening the finished pack (`features/open-pack`) or showing anything (`../ui/`).
 * Runs in: Electron renderer.
 *
 * INVARIANT: a build belongs to the model and not to the dialog: closing the dialog leaves it running, and
 * the dialog shows it when it is opened again.
 */
import { ok, type ItemId } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type {
  Api,
  AreaAnswer,
  AreaCut,
  BuildFailureCode,
  BuildStep,
  Compared,
  HeightsRole,
  JoinPacks,
  LibraryRoot,
  NewPack,
  NewPackFile,
  NewPackProgress,
  PackQuality,
} from '@/shared/api/index.ts';
import { newestOnly } from '@/shared/lib/index.ts';
import { around, keptView, overlaps, type Box } from './area.ts';
import { createBegunAreas, type BegunArea, type BegunAreas } from './begun-areas.ts';
import {
  buildingHeightsOf,
  estimatesOf,
  USUAL_HEIGHTS,
  type TypedHeights,
} from './building-heights.ts';
import {
  answerInto,
  askingOf,
  boxOf,
  errorMm,
  finestOf,
  heightsOf,
  landOf,
  likelyDatum,
  firstErrorMm,
  nameFrom,
  idsOf,
  NO_FILES,
  PICTURE_WIDTH,
  readInto,
  rolesOf,
  usableOf,
  type Datum,
  type FilesModel,
  type FilesState,
  type Picture,
  type SaidRoles,
  type Source,
} from './files.ts';
import {
  createSmallerCopy,
  type FillingDeps,
  type SmallerCopy,
  type WantedCopy,
} from './smaller-copy.ts';

/** What a pack of one quality costs. */
export interface Cost {
  readonly packBytes: number;
  /** Needed while it is built, the pack included. */
  readonly workBytes: number;
  readonly seconds: number;
}

/** What main says of a pack in the chosen area; `size` is `null` when no pack can have it. */
export interface Estimate {
  /** How an area that is larger than one pack can be cut; null for one that is a pack, or nothing. */
  readonly cuts: Readonly<Record<PackQuality, readonly AreaCut[]>> | null;
  readonly size:
    | ({
        readonly utmZone: number;
        /** The files themselves, which the pack may keep too. */
        readonly originalBytes: number;
      } & Readonly<Record<PackQuality, Cost>>)
    | null;
  readonly freeBytes: number;
}

/** A build under way, from the press on "Build pack" on. Times are milliseconds of `now`. */
export interface RunningBuild {
  readonly kind: 'running';
  readonly startedMs: number;
  /** When each step began, in their order; the last one is under way. */
  readonly steps: readonly { readonly step: BuildStep; readonly sinceMs: number }[];
  /** Which pack of a large area it is, from 1, and which was the first of this build; null for a pack alone. */
  readonly pack: { readonly at: number; readonly of: number; readonly first: number } | null;
}

/** The build of one pack. */
export type PackBuild =
  | RunningBuild
  | { readonly kind: 'built'; readonly item: ItemId; readonly compared: Compared }
  | { readonly kind: 'failed'; readonly code: BuildFailureCode; readonly details: string };

/** One build; that of a large area ends with what became of each of its packs. */
export type Build = PackBuild | { readonly kind: 'area'; readonly area: AreaAnswer };

/** A build that begins at `startedMs`. */
export const begun = (startedMs: number): RunningBuild => ({
  kind: 'running',
  startedMs,
  steps: [],
  pack: null,
});

/**
 * `build` in the step that main told, which began at `sinceMs`; two parts of the builder may be one step here.
 * Each pack of a large area has the steps anew.
 */
export function withStep(
  build: RunningBuild,
  { step, pack }: Omit<Extract<NewPackProgress, { kind: 'building' }>, 'kind'>,
  sinceMs: number,
): RunningBuild {
  if (pack !== null && pack.at !== build.pack?.at) {
    const next = { at: pack.at, of: pack.of, first: build.pack?.first ?? pack.at };
    return { ...build, steps: [{ step, sinceMs }], pack: next };
  }
  if (build.steps.at(-1)?.step === step) return build;
  return { ...build, steps: [...build.steps, { step, sinceMs }] };
}

/** How the build of one pack ended; null for one that was stopped. */
export function packAnswerOf(reply: Awaited<ReturnType<JoinPacks['join']>>): PackBuild | null {
  if (!reply.ok) {
    const { code } = reply.error;
    if (code === 'user.cancelled') return null;
    const failure = code === 'new-pack.tools-missing' ? 'tools-missing' : 'failed';
    return { kind: 'failed', code: failure, details: code };
  }
  if (reply.value.outcome === 'built') {
    const { item, compared } = reply.value;
    return { kind: 'built', item, compared };
  }
  const { code, details } = reply.value;
  return { kind: 'failed', code, details };
}

/** How a build ended; null for one that was stopped. */
function answerOf(reply: Awaited<ReturnType<NewPack['build']>>): Build | null {
  if (!reply.ok) return packAnswerOf(reply);
  const { value } = reply;
  return value.outcome === 'area' ? { kind: 'area', area: value } : packAnswerOf(ok(value));
}

export interface NewPackState extends FilesState, TypedHeights {
  readonly isOpen: boolean;
  readonly step: 'files' | 'area' | 'build';
  /** What the planner said that a file with heights shows, by its number. */
  readonly roles: SaidRoles;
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
  /** The longest side of a pack of a large area, by which its cut is chosen; null for the first cut. */
  readonly sideM: number | null;
  /** The large areas whose packs are not all built. */
  readonly begun: readonly BegunArea[];
  /** The one of them that was gone back to, for as long as its answers stand. */
  readonly resumed: BegunArea | null;
  /** Of the area as it was last asked; `null` until the first answer. */
  readonly estimate: Estimate | null;
  /** The library folder that the pack goes into; `null` is the application's own. */
  readonly root: LibraryRoot | null;
  readonly build: Build | null;
  /** A smaller copy that waits for a yes, because a new pack is not finished yet. */
  readonly wantedCopy: WantedCopy | null;
}

export interface NewPackModel extends FilesModel, SmallerCopy, Omit<BegunAreas, 'look'> {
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
  readonly setBuildingHeight: (which: keyof TypedHeights, text: string) => void;
  readonly setSource: (id: number, source: Source) => void;
  /** Moves the frame; with `isDone` main is asked what a pack of it would be. */
  readonly setArea: (area: Box, isDone: boolean) => void;
  /** Asks main for a library folder to put the pack into. */
  readonly chooseFolder: () => Promise<void>;
  readonly build: () => Promise<void>;
  /** Chooses the cut of a large area by the longest side of its packs. */
  readonly setSide: (sideM: number) => void;
  /** Stops the build. Nothing of a single pack stays; of a large area the finished packs do. */
  readonly stop: () => Promise<void>;
  /** Follows the progress that main tells; returns the stop. */
  readonly connect: () => () => void;
}

export interface NewPackDeps {
  readonly api: Pick<Api, 'library'> & { readonly newPack: NewPack };
  /** Milliseconds of a clock that only goes forward. */
  readonly now: () => number;
}

/** The files without those that show what stands on the ground. */
export function groundOf({ files, roles }: Pick<NewPackState, 'files' | 'roles'>): NewPackFile[] {
  const shown = rolesOf(files, roles);
  return files.filter(({ id }) => (shown.get(id) ?? 'ground') === 'ground');
}

/** The ways to cut the area at the chosen quality; none for an area that is one pack. */
export const cutsOf = ({
  estimate,
  quality,
}: Pick<NewPackState, 'estimate' | 'quality'>): readonly AreaCut[] =>
  estimate?.cuts?.[quality] ?? [];

/** The way that is chosen; `null` for an area that is one pack. */
export function cutOf(state: Pick<NewPackState, 'estimate' | 'quality' | 'sideM'>): AreaCut | null {
  const cuts = cutsOf(state);
  return cuts.find(({ sideM }) => sideM === state.sideM) ?? cuts[0] ?? null;
}

/** What the pack or packs as they are chosen now cost, the kept files included; `null` while it is not known. */
export function costOf(state: NewPackState): Cost | null {
  const { estimate, quality, isKeepingFiles } = state;
  const cut = cutOf(state);
  if (cut !== null) {
    const files = isKeepingFiles ? cut.originalBytes : 0;
    const { packBytes, workBytes, seconds } = cut;
    return { packBytes: packBytes + files, workBytes: workBytes + files, seconds };
  }
  const size = estimate?.size ?? null;
  if (size === null) return null;
  const { packBytes, workBytes, seconds } = size[quality];
  const kept = isKeepingFiles ? size.originalBytes : 0;
  return { packBytes: packBytes + kept, workBytes: workBytes + kept, seconds };
}

/** Whether there are heights, and no file that waits for an answer. */
export const canGoOn = ({ files, roles, reading }: NewPackState): boolean =>
  reading === null && heightsOf(landOf(files, roles)).length > 0 && askingOf(files).length === 0;

/** What the area step starts with, for the ground files that were not there yet when it was last shown. */
function prefilled(files: readonly NewPackFile[]): Partial<NewPackState> {
  const [finest] = heightsOf(files);
  const everything = around(heightsOf(files).map(boxOf));
  const whole = around(finestOf(files).map(boxOf));
  if (finest === undefined || everything === null || whole === null) return {};
  const mm = firstErrorMm(finest);
  return {
    name: nameFrom(finest.name),
    datum: likelyDatum(finest),
    verticalError: String(mm / 1000),
    view: keptView(null, whole, everything),
    area: whole,
    sideM: null,
    resumed: null,
    picture: null,
    estimate: null,
  };
}

/** The usual heights as a build takes them. */
const usual = { typicalMm: 8000, floorMm: 3000 } as const;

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
  ...USUAL_HEIGHTS,
  view: null,
  area: null,
  picture: null,
  sideM: null,
  begun: [],
  resumed: null,
  estimate: null,
  root: null,
  build: null,
  wantedCopy: null,
};

/** Whether everything that a build needs is there. */
export function canBuild(state: NewPackState): boolean {
  const { name, area, estimate, files, roles } = state;
  const isEstimating = estimatesOf(files, roles, area) !== null;
  if (isEstimating && buildingHeightsOf(state) === null) return false;
  if (name.trim() === '' || area === null || errorMm(state.verticalError) === null) return false;
  return estimate !== null && (estimate.size !== null || cutOf(state) !== null);
}

/** Whether packs of a large area are missing that could be built; one without heights could not. */
export const isUnfinished = ({ failed }: AreaAnswer): boolean =>
  failed.some(({ code }) => code !== 'no-heights');

/** Whether the area holds heights of any file. */
export const hasHeights = ({ files, roles, area }: NewPackState): boolean =>
  area !== null && heightsOf(landOf(files, roles)).some(({ box }) => overlaps(box, area));

/** Makes the one model of the application. */
export function createNewPack({ api, now }: NewPackDeps): NewPackModel {
  const store = createStore<NewPackState>()(() => START);
  const get = store.getState;
  const set = (change: Partial<NewPackState>): void => {
    store.setState(change);
  };
  /** What the planner says otherwise: packs of an area that was gone back to are not of this one any more. */
  const change = (said: Partial<NewPackState>): void => {
    set({ ...said, resumed: null });
  };
  /** The files that the answers of the area step were filled in for. */
  let filledFor = '';
  /** The files that are used now, with where they lie and which of them are the ground. */
  const usedNow = (): string =>
    JSON.stringify([
      usableOf(get().files).map(({ id, box }) => [id, box]),
      heightsOf(groundOf(get())).map(({ id }) => id),
    ]);
  /** The answers of the area step are those of a finished pack: they stay when files are answered for. */
  let isAnswered = false;
  /** Raised by `discard`: an answer that comes after it is about nothing any more. */
  let round = 0;

  const look = newestOnly(async (wantsPicture: boolean) => {
    const { files, roles, area, view, root, picture } = get();
    if (area === null || view === null) return;
    const mine = round;
    const box: [number, number, number, number] = [...view];
    const land = usableOf(landOf(files, roles)).map(({ id }) => id);
    const reply = await api.newPack.preview({
      purpose: 'pack',
      files: land,
      trees: usableOf(files).flatMap(({ id }) => (land.includes(id) ? [] : [id])),
      area: [...area],
      rootId: root?.id ?? null,
      picture: wantsPicture || picture === null ? { box, width: PICTURE_WIDTH } : null,
    });
    if (mine !== round || !reply.ok) return;
    const { size, cuts, freeBytes, picture: drawn } = reply.value;
    set({
      estimate: { size, cuts, freeBytes },
      ...(drawn === null ? {} : { picture: { view, ...drawn } }),
    });
  });

  const read = async (call: () => ReturnType<NewPack['chooseFiles']>): Promise<void> => {
    if (get().step !== 'files') return;
    const before = get().files.length;
    await readInto(call, get, set, () => round);
    if (get().files.length !== before) change({});
  };

  function forget(): void {
    round += 1;
    filledFor = '';
    isAnswered = false;
    // The folder is kept: the next pack most likely goes there too.
    const { root, begun: known } = get();
    set({ ...START, root, begun: known });
  }

  async function discard(): Promise<void> {
    forget();
    await api.newPack.cancel('pack', true);
  }

  const filling: FillingDeps = {
    api,
    get,
    set,
    begin() {
      forget();
      const mine = round;
      return () => mine !== round;
    },
    onAnswered() {
      isAnswered = true;
      if (!canGoOn(get())) return;
      set({ step: 'area' });
      filledFor = usedNow();
      look(true);
    },
    onChanged: () => {
      look(false);
    },
  };
  const smaller = createSmallerCopy(filling);
  const areas = createBegunAreas(filling);

  return {
    store,
    show() {
      set({ isOpen: true });
      void areas.look();
    },
    hide() {
      // A pack that is finished has nothing left to come back to.
      const { build } = get();
      const isOver = build?.kind === 'built' || build?.kind === 'area';
      if (isOver) void discard();
      else set({ isOpen: false });
    },
    discard,
    chooseFiles: () => read(() => api.newPack.chooseFiles('pack', idsOf(get()))),
    takeDropped(files) {
      set({ isOpen: true, ...(get().step === 'area' ? { step: 'files' } : {}) });
      void read(() => api.newPack.addDropped('pack', idsOf(get()), files));
    },
    answer: (id, change) => answerInto(api, 'pack', [id, change], get, set, () => round),
    remove(id) {
      change({ files: get().files.filter((file) => file.id !== id) });
    },
    toArea() {
      const used = usedNow();
      const isNew = used !== filledFor;
      filledFor = used;
      const isEmpty = isNew && !isAnswered;
      isAnswered = false;
      set({ step: 'area', ...(isEmpty ? prefilled(groundOf(get())) : {}) });
      look(isNew);
    },
    back() {
      const { step } = get();
      set(step === 'build' ? { step: 'area', build: null } : { step: 'files' });
      if (step === 'build') look(false);
    },
    setRole(id, role) {
      change({ roles: { ...get().roles, [id]: role } });
    },
    setSide(sideM) {
      change({ sideM });
    },
    resume: areas.resume,
    forgetArea: areas.forgetArea,
    setQuality(quality) {
      change({ quality });
    },
    setKeepingFiles(isKeepingFiles) {
      change({ isKeepingFiles });
    },
    setName(name) {
      change({ name });
    },
    setDatum(datum) {
      change({ datum });
    },
    setVerticalError(verticalError) {
      change({ verticalError });
    },
    setBuildingHeight(which, text) {
      set({ [which]: text });
    },
    setSource(id, source) {
      const files = get().files.map((file) =>
        file.id === id && file.kind !== 'unusable' ? { ...file, source } : file,
      );
      change({ files });
    },
    setArea(area, isDone) {
      change({ area });
      if (!isDone) return;
      const everything = around(heightsOf(landOf(get().files, get().roles)).map(boxOf));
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
      const shown = rolesOf(files, roles);
      set({ step: 'build', build: begun(now()) });
      const reply = await api.newPack.build({
        name: name.trim(),
        area: [...area],
        files: usableOf(files).map(({ id, source }) => ({
          id,
          source,
          role: shown.get(id) ?? 'ground',
        })),
        verticalDatum: datum,
        verticalErrorMm,
        // Asked only where a pack estimates something.
        buildingHeights: buildingHeightsOf(state) ?? usual,
        isPublishedError: heightsOf(groundOf(state))[0]?.verticalErrorMm === verticalErrorMm,
        quality,
        isKeepingFiles,
        sideM: cutOf(state)?.sideM ?? null,
        rootId: state.root?.id ?? null,
      });
      if (mine !== round) return;
      const build = answerOf(reply);
      // A stopped build goes back to the answers.
      set(build === null ? { step: 'area', build } : { build });
    },
    ...smaller,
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
          set({ build: withStep(build, progress, now()) });
        }
      }),
  };
}
