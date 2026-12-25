/**
 * Which answers another map pack changed (`docs/plans/map-projects.md` section 3).
 *
 * @remarks
 * Owns: when two answers read the same to a planner, and the list of those that do not.
 * Does not own: when they are compared (`keep-in-project.ts`), the words (`../ui/use-changed-answers.ts`) or
 * the message (`features/manage-projects`).
 * Runs in: Electron renderer, without the DOM.
 */
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { Asked, SavedAnswer } from './kept-part.ts';

/** A pack with the better heights that lie over it. */
interface Heights {
  readonly contentHash: string;
  readonly patches: readonly string[];
}

export const packOf = ({ pack, patches }: SavedAnswer): Heights => ({ contentHash: pack, patches });

export const isSamePack = (one: Heights, other: Heights): boolean =>
  one.contentHash === other.contentHash && one.patches.join() === other.patches.join();

export interface ChangedAnswer extends Omit<Asked, 'answer'> {
  readonly was: SavedAnswer;
  /** Null when it lies outside the pack that is on the map. */
  readonly now: SavedAnswer | null;
}

export interface AnswerChanges {
  /** How many were worked out again on a pack that the project was not opened with. */
  readonly again: number;
  /** Those of them that say something else. */
  readonly changed: readonly ChangedAnswer[];
}

export const createAnswerChanges = (): StoreApi<AnswerChanges> =>
  createStore<AnswerChanges>()(() => ({ again: 0, changed: [] }));

const MM = 1000;
const PER_CENT = 10;
/** Both of a probable answer read as "uncertain". */
const wordOf = ({ sees }: SavedAnswer): string =>
  sees === 'marginal-visible' || sees === 'marginal-hidden' ? 'uncertain' : String(sees);
const isNear = (one: number | null, other: number | null, least: number): boolean =>
  one === null || other === null ? one === other : Math.abs(one - other) < least;

/** Whether both read the same: a metre of height or one per cent of a view is a difference, less is none. */
export const readsSame = (one: SavedAnswer, other: SavedAnswer): boolean =>
  wordOf(one) === wordOf(other) &&
  isNear(one.lowestMm, other.lowestMm, MM) &&
  isNear(one.highestMm, other.highestMm, MM) &&
  isNear(one.seenMilli, other.seenMilli, PER_CENT);
