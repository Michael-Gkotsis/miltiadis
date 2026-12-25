/**
 * The drawings and the types before and after the present ones (ADR-0074).
 *
 * @remarks
 * Owns: how far back undo goes, and which changes that follow each other are one step.
 * Does not own: the present list (`measure-session.ts`).
 * Runs in: Electron renderer, without the DOM.
 *
 * A step is the whole set. Drawings are never changed in place, so two sets share all that is the same in
 * both and a step costs little.
 */
import type { Measurement } from './measurement.ts';
import type { OwnType } from './own-types.ts';

export type Drawings = readonly Measurement[];

/** All that the planner has made: what one step of the undo holds. */
export interface Drawn {
  readonly committed: Drawings;
  readonly ownTypes: readonly OwnType[];
}

const MOST_STEPS = 200;
/** Letters typed and a slider dragged are one change while no longer passes between two of them. */
const SAME_WITHIN_MS = 1_000;

export interface History {
  /**
   * Keeps `before`, what a change takes the place of. Changes that follow each other at once with
   * the same `key` are undone together; `null` for one that stands alone.
   */
  readonly record: (before: Drawn, key: string | null, nowMs: number) => void;
  /** What to go back to from `now`; null where there is none. */
  readonly undo: (now: Drawn) => Drawn | null;
  readonly redo: (now: Drawn) => Drawn | null;
  readonly canUndo: () => boolean;
  readonly canRedo: () => boolean;
  /** Forgets everything, where another set takes the place of this one. */
  readonly clear: () => void;
}

export function createHistory(): History {
  let past: readonly Drawn[] = [];
  let future: readonly Drawn[] = [];
  let last: { readonly key: string | null; readonly atMs: number } | null = null;
  return {
    record(before, key, nowMs) {
      const isSame = key !== null && last?.key === key && nowMs - last.atMs < SAME_WITHIN_MS;
      if (!isSame) past = [...past, before].slice(-MOST_STEPS);
      future = [];
      last = { key, atMs: nowMs };
    },
    undo(now) {
      const before = past.at(-1);
      if (before === undefined) return null;
      past = past.slice(0, -1);
      future = [...future, now];
      last = null;
      return before;
    },
    redo(now) {
      const after = future.at(-1);
      if (after === undefined) return null;
      future = future.slice(0, -1);
      past = [...past, now];
      last = null;
      return after;
    },
    canUndo: () => past.length > 0,
    canRedo: () => future.length > 0,
    clear() {
      past = [];
      future = [];
      last = null;
    },
  };
}
