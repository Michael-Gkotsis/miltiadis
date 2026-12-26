/**
 * Large areas that were begun and whose packs are not all built (M16 plan T14, T15).
 *
 * @remarks
 * Owns: the list of them, going back to one with its files and answers, and taking one off the list.
 * Does not own: remembering them or their packs (main), or the build that goes on (`new-pack.ts`).
 * Runs in: Electron renderer.
 */
import type { NewPack } from '@/shared/api/index.ts';
import { keptView } from './area.ts';
import { typedHeightsOf } from './building-heights.ts';
import { isDatum, readFailureOf } from './files.ts';
import { readAgain, type FillingDeps } from './smaller-copy.ts';

/** A large area whose packs are not all built. */
export type BegunArea = Extract<
  Awaited<ReturnType<NewPack['unfinished']>>,
  { ok: true }
>['value']['areas'][number];

export interface BegunAreas {
  /** Asks main which there are. */
  readonly look: () => Promise<void>;
  /** Goes back to `area`: its files are read again and its answers filled in, ready to build the rest. */
  readonly resume: (area: BegunArea) => Promise<void>;
  /** Takes an area off the list. Its finished packs stay. */
  readonly forgetArea: (id: string) => Promise<void>;
}

/** Makes the part of the model that knows the areas that were begun. */
export function createBegunAreas({ api, set, begin, onAnswered }: FillingDeps): BegunAreas {
  async function look(): Promise<void> {
    const reply = await api.newPack.unfinished();
    if (reply.ok) set({ begun: reply.value.areas });
  }
  return {
    look,
    async resume(begun) {
      const isOver = begin();
      set({ isOpen: true, reading: { done: 0, total: 0 } });
      const reply = await api.newPack.resume(begun.id);
      if (isOver()) return;
      set({ reading: null });
      if (!reply.ok) {
        set({ readFailure: readFailureOf(reply.error) });
        return;
      }
      const { files, answers } = reply.value;
      const { name, area, quality, isKeepingFiles, sideM, verticalDatum, buildingHeights } =
        answers;
      set({
        ...readAgain(files),
        name,
        area,
        view: keptView(null, area, area),
        quality,
        isKeepingFiles,
        sideM,
        ...(isDatum(verticalDatum) ? { datum: verticalDatum } : {}),
        ...typedHeightsOf(buildingHeights),
        verticalError: String(answers.verticalErrorMm / 1000),
        resumed: begun,
      });
      onAnswered();
    },
    async forgetArea(id) {
      await api.newPack.forgetArea(id);
      await look();
    },
  };
}
