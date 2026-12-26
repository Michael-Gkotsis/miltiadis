/**
 * A smaller pack made out of an exact one: of the files that an open pack kept, or of those that a pack was
 * just built from (M2 plan 1.9, T187).
 *
 * @remarks
 * Owns: `createSmallerCopy`, the answers it starts with, and the question before an unfinished new pack goes.
 * Does not own: reading the kept files (main), the steps of the dialog or the build (`new-pack.ts`).
 * Runs in: Electron renderer.
 */
import type { OpenPack } from '@/entities/terrain-pack/index.ts';
import type { NewPack } from '@/shared/api/index.ts';
import { keptView } from './area.ts';
import { typedHeightsOf } from './building-heights.ts';
import { isDatum, readFailureOf } from './files.ts';
import type { NewPackState } from './new-pack.ts';

/** An open pack to make a smaller copy of, and the name of the copy. */
export interface WantedCopy {
  readonly mountId: string;
  readonly name: string;
}

export interface SmallerCopy {
  /**
   * Shows the answers for a smaller pack, called `name`, of the files that the open pack `from` kept. While a
   * new pack is not finished the dialog asks first (`wantedCopy`).
   */
  readonly showSmaller: (from: OpenPack, name: string) => Promise<void>;
  /** Answers that question: the copy takes the place of the new pack, or the new pack goes on. */
  readonly decideCopy: (isWanted: boolean) => Promise<void>;
  /** Goes from a finished pack to the answers for a smaller one of the same files, called `name`. */
  readonly toSmaller: (name: string) => void;
}

/** What the model of the new pack gives to those who fill it in from something that was made or begun. */
export interface FillingDeps {
  readonly api: {
    readonly newPack: Pick<NewPack, 'addKept' | 'unfinished' | 'resume' | 'forgetArea'>;
  };
  readonly get: () => NewPackState;
  readonly set: (change: Partial<NewPackState>) => void;
  /** Forgets everything; the answer says later whether that happened again. */
  readonly begin: () => () => boolean;
  /** The files and the answers of the pack are in the state. */
  readonly onAnswered: () => void;
  /** What a pack costs has to be asked again. */
  readonly onChanged: () => void;
}

type Kept = Extract<Awaited<ReturnType<NewPack['addKept']>>, { ok: true }>['value'];

/** The part of the state that holds files which were read again, with what was said of them. */
export const readAgain = (
  files: Kept['files'],
): Pick<NewPackState, 'files' | 'answers' | 'roles'> => ({
  files: files.map(({ file }) => file),
  answers: Object.fromEntries(
    files.map(({ file, crs, shapes, layers }) => [file.id, { crs, shapes, layers }]),
  ),
  roles: Object.fromEntries(
    files.flatMap(({ file, role }) => (file.kind === 'heights' ? [[file.id, role]] : [])),
  ),
});

const SMALLER = { quality: 'smaller', isKeepingFiles: false } as const;

/** The state after the files that a pack kept were read: what they are, and what its planner answered. */
function stateOf({ files, answers }: Kept, name: string): Partial<NewPackState> {
  const { area, verticalDatum, verticalErrorMm, buildingHeights } = answers;
  return {
    ...SMALLER,
    name,
    ...readAgain(files),
    area,
    view: keptView(null, area, area),
    ...(verticalDatum !== null && isDatum(verticalDatum) ? { datum: verticalDatum } : {}),
    ...(buildingHeights !== null && typedHeightsOf(buildingHeights)),
    verticalError: verticalErrorMm === null ? '' : String(verticalErrorMm / 1000),
  };
}

/** Makes the part of the model that makes smaller copies. */
export function createSmallerCopy(deps: FillingDeps): SmallerCopy {
  const { api, get, set } = deps;

  async function read({ mountId, name }: WantedCopy): Promise<void> {
    const isOver = deps.begin();
    set({ isOpen: true, reading: { done: 0, total: 0 } });
    const reply = await api.newPack.addKept(mountId);
    if (isOver()) return;
    set({ reading: null });
    if (!reply.ok) {
      set({ readFailure: readFailureOf(reply.error) });
      return;
    }
    set(stateOf(reply.value, name));
    deps.onAnswered();
  }

  return {
    async showSmaller({ mountId }, name) {
      const { build, files, reading } = get();
      const copy = { mountId, name };
      if (build?.kind === 'built' || (files.length === 0 && reading === null)) await read(copy);
      // One pack is built at a time: the dialog shows how that one stands.
      else set({ isOpen: true, wantedCopy: build?.kind === 'running' ? null : copy });
    },
    async decideCopy(isWanted) {
      const { wantedCopy } = get();
      set({ wantedCopy: null });
      if (isWanted && wantedCopy !== null) await read(wantedCopy);
    },
    toSmaller(name) {
      set({ ...SMALLER, step: 'area', build: null, name });
      deps.onChanged();
    },
  };
}
