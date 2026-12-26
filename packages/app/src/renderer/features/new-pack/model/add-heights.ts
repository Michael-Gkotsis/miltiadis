/**
 * Better heights for a part of the open pack, from a planner's own files: the files, what is said about
 * them, and how they meet the pack (M2 plan 4.16, T22).
 *
 * @remarks
 * Owns: the state of the dialog and its three steps, what is filled in beforehand, and the calls to main
 * that add heights and take them away.
 * Does not own: the list of files (`files.ts`), cutting the heights out of them (main), what lies over the
 * pack now (`entities/terrain-pack`) or the calculations, which follow the pack store.
 * Runs in: Electron renderer.
 *
 * INVARIANT: the work belongs to the model and to the pack it was started for: closing the dialog leaves it
 * running, and an answer about a pack that was replaced meanwhile changes nothing on the map.
 */
import type { PackManifest, TerrainPatch } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { OpenPack, PackStore } from '@/entities/terrain-pack/index.ts';
import type { Api, BuildFailureCode, BuildStep, NewPack } from '@/shared/api/index.ts';
import { around, keptView, overlaps, type Box } from './area.ts';
import {
  answerInto,
  boxOf,
  errorMm,
  heightsOf,
  likelyDatum,
  firstErrorMm,
  nameFrom,
  idsOf,
  NO_FILES,
  PICTURE_WIDTH,
  readInto,
  type Datum,
  type FilesModel,
  type FilesState,
  type Picture,
  type Source,
} from './files.ts';

/** The steps of the work, in their order. */
export const HEIGHTS_STEPS = ['files', 'heights', 'grid'] as const satisfies readonly BuildStep[];

/** One adding, from the press on "Add heights" on. */
export type Adding =
  | { readonly kind: 'running'; readonly step: BuildStep }
  | {
      readonly kind: 'added';
      readonly patch: TerrainPatch;
      /** The cell with which the heights are stored: the file's, or the finest that the pack holds. */
      readonly cellMm: number;
      /** The vertical error that the pack states for its own heights. */
      readonly packErrorMm: number | null;
    }
  | { readonly kind: 'failed'; readonly code: BuildFailureCode; readonly details: string };

export interface AddHeightsState extends FilesState {
  readonly isOpen: boolean;
  readonly step: 'files' | 'details' | 'add';
  readonly name: string;
  readonly datum: Datum;
  /** The vertical error in metres, as it is typed. */
  readonly verticalError: string;
  /** The day of the survey, as it is typed; empty when it is not known. */
  readonly acquiredOn: string;
  readonly source: Source;
  readonly picture: Picture | null;
  readonly adding: Adding | null;
  /** The last one could not be taken away. */
  readonly isRemoveFailed: boolean;
}

export interface AddHeightsModel extends FilesModel {
  readonly store: StoreApi<AddHeightsState>;
  /** Shows the dialog where it was left. */
  readonly show: () => void;
  /** Closes the dialog; files, answers and work that runs stay. */
  readonly hide: () => void;
  /** Stops everything, forgets the files and closes the dialog. */
  readonly discard: () => Promise<void>;
  /** Takes files that were dropped on the window. */
  readonly takeDropped: (files: readonly File[]) => void;
  readonly toDetails: () => void;
  readonly back: () => void;
  readonly change: (
    answers: Partial<
      Pick<AddHeightsState, 'name' | 'datum' | 'verticalError' | 'acquiredOn' | 'source'>
    >,
  ) => void;
  readonly add: () => Promise<void>;
  /** Stops the work; nothing of it stays. */
  readonly stop: () => Promise<void>;
  /** Takes added heights away from the open pack. */
  readonly takeAway: (patchId: string) => Promise<void>;
  /** Follows the progress that main tells; returns the stop. */
  readonly connect: () => () => void;
}

export interface AddHeightsDeps {
  readonly api: {
    readonly newPack: NewPack;
    readonly packs: Pick<Api['packs'], 'addHeights' | 'removeHeights'>;
  };
  readonly packs: PackStore;
}

const START: AddHeightsState = {
  ...NO_FILES,
  isOpen: false,
  step: 'files',
  name: '',
  datum: 'EPSG:5714',
  verticalError: '',
  acquiredOn: '',
  source: { title: '', licence: '', attribution: '' },
  picture: null,
  adding: null,
  isRemoveFailed: false,
};

/** The typed day as a manifest writes it; `null` for none, `undefined` for one that does not exist. */
export function dayOf(text: string): string | null | undefined {
  const typed = text.trim();
  if (typed === '') return null;
  const parts = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(typed);
  if (parts === null) return undefined;
  const [, year = '', month = '', day = ''] = parts;
  const iso = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const date = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso) ? iso : undefined;
}

/** The cell of added heights in a pack. */
export function storedCellMm({ layers }: TerrainPatch, { analysisGrid }: PackManifest): number {
  return (analysisGrid?.frame.cellMm ?? 0) * 2 ** (layers[0]?.nativeLevel ?? 0);
}

/** Whether any of the files has heights on the ground of the pack, as far as their boxes say. */
export function isInPack(files: FilesState['files'], pack: OpenPack | null): boolean {
  if (pack === null) return false;
  const { minLonE7, minLatE7, maxLonE7, maxLatE7 } = pack.manifest.extentE7;
  const ground: Box = [minLonE7 / 1e7, minLatE7 / 1e7, maxLonE7 / 1e7, maxLatE7 / 1e7];
  return heightsOf(files).some(({ box }) => overlaps(box, ground));
}

/** Whether everything that the work needs is there. */
export function canAdd(state: AddHeightsState, pack: OpenPack | null): boolean {
  const { files, name, verticalError, acquiredOn } = state;
  if (name.trim() === '' || errorMm(verticalError) === null) return false;
  return dayOf(acquiredOn) !== undefined && isInPack(files, pack);
}

/** Makes the one model of the application. */
export function createAddHeights({ api, packs }: AddHeightsDeps): AddHeightsModel {
  const store = createStore<AddHeightsState>()(() => START);
  const get = store.getState;
  const set = (change: Partial<AddHeightsState>): void => {
    store.setState(change);
  };
  /** The files that the answers were filled in for. */
  let filledFor = '';
  /** Raised by `discard`: an answer that comes after it is about nothing any more. */
  let round = 0;

  async function draw(): Promise<void> {
    const heights = heightsOf(get().files);
    const everything = around(heights.map(boxOf));
    if (everything === null) return;
    const mine = filledFor;
    const view = keptView(null, everything, everything);
    const reply = await api.newPack.preview({
      purpose: 'heights',
      trees: [],
      files: heights.map(({ id }) => id),
      area: [...everything],
      rootId: null,
      picture: { box: [...view], width: PICTURE_WIDTH },
    });
    if (mine !== filledFor || !reply.ok || reply.value.picture === null) return;
    set({ picture: { view, ...reply.value.picture } });
  }

  const read = (call: () => ReturnType<NewPack['chooseFiles']>): Promise<void> =>
    get().step === 'files' ? readInto(call, get, set, () => round) : Promise.resolve();

  async function discard(): Promise<void> {
    round += 1;
    filledFor = '';
    set(START);
    await api.newPack.cancel('heights', true);
  }

  return {
    store,
    show() {
      set({ isOpen: true });
    },
    hide() {
      // Heights that were added leave nothing to come back to.
      if (get().adding?.kind === 'added') void discard();
      else set({ isOpen: false });
    },
    discard,
    chooseFiles: () => read(() => api.newPack.chooseFiles('heights', idsOf(get()))),
    takeDropped(files) {
      if (get().step === 'details') set({ step: 'files' });
      void read(() => api.newPack.addDropped('heights', idsOf(get()), files));
    },
    answer: (id, change) => answerInto(api, 'heights', [id, change], get, set, () => round),
    remove(id) {
      set({ files: get().files.filter((file) => file.id !== id) });
    },
    toDetails() {
      const heights = heightsOf(get().files);
      const [finest] = heights;
      if (finest === undefined) return;
      const used = JSON.stringify(heights.map(({ id, box }) => [id, box]));
      set({ step: 'details' });
      if (used === filledFor) return;
      filledFor = used;
      const mm = firstErrorMm(finest);
      set({
        name: nameFrom(finest.name),
        datum: likelyDatum(finest),
        source: finest.source,
        verticalError: String(mm / 1000),
        acquiredOn: '',
        picture: null,
      });
      void draw();
    },
    back() {
      set(get().step === 'add' ? { step: 'details', adding: null } : { step: 'files' });
    },
    change(answers) {
      set(answers);
    },
    async add() {
      const state = get();
      const { pack } = packs.store.getState();
      const verticalErrorMm = errorMm(state.verticalError);
      const heights = heightsOf(state.files);
      if (pack === null || verticalErrorMm === null || !canAdd(state, pack)) return;
      if (state.adding?.kind === 'running') return;
      const { mountId, manifest } = pack;
      const mine = round;
      set({ step: 'add', adding: { kind: 'running', step: 'files' } });
      const reply = await api.packs.addHeights({
        mountId,
        files: heights.map(({ id }) => id),
        name: state.name.trim(),
        source: state.source,
        acquiredOn: dayOf(state.acquiredOn) ?? null,
        verticalDatum: state.datum,
        verticalErrorMm,
        isPublishedError: heights[0]?.verticalErrorMm === verticalErrorMm,
      });
      if (reply.ok && reply.value.outcome === 'added') {
        packs.send({ kind: 'patched', mountId, patches: reply.value.patches });
      }
      if (mine !== round) return;
      if (!reply.ok) {
        const { code } = reply.error;
        // Work that was stopped goes back to the answers.
        if (code === 'user.cancelled') set({ step: 'details', adding: null });
        else {
          const failure = code === 'new-pack.tools-missing' ? 'tools-missing' : 'failed';
          set({ adding: { kind: 'failed', code: failure, details: code } });
        }
        return;
      }
      if (reply.value.outcome === 'failed') {
        const { code, details } = reply.value;
        set({ adding: { kind: 'failed', code, details } });
        return;
      }
      const { patches, patchId } = reply.value;
      const patch = patches.find((found) => found.patchId === patchId);
      const own = manifest.analysisGrid?.layers.find(({ key }) => key === 'elevation');
      set({
        adding:
          patch === undefined
            ? { kind: 'failed', code: 'failed', details: patchId }
            : {
                kind: 'added',
                patch,
                cellMm: storedCellMm(patch, manifest),
                packErrorMm: own?.verticalErrorMm ?? null,
              },
      });
    },
    async stop() {
      await api.newPack.cancel('heights', false);
    },
    async takeAway(patchId) {
      const { pack } = packs.store.getState();
      if (pack === null) return;
      const { mountId } = pack;
      const reply = await api.packs.removeHeights(mountId, patchId);
      set({ isRemoveFailed: !reply.ok });
      if (reply.ok) packs.send({ kind: 'patched', mountId, patches: reply.value.patches });
    },
    connect: () =>
      api.newPack.onProgress('heights', (progress) => {
        const { reading, adding } = get();
        if (progress.kind === 'reading') {
          const { done, total } = progress;
          if (reading !== null) set({ reading: { done, total } });
        } else if (adding?.kind === 'running') {
          set({ adding: { kind: 'running', step: progress.step } });
        }
      }),
  };
}
