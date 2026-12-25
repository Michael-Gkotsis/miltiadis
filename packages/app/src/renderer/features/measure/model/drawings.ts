/**
 * The drawings of a map and the planner's own types: the document that the tools work on (ADR-0074).
 *
 * @remarks
 * Owns: the present set, the numbers it gives out, and the one way to change it, with its undo.
 * Does not own: what a change does (its caller's recipe, mostly from `../lib/changes.ts`), what is chosen or
 * under way (`measure-state.ts`) or how a drawing looks on the map (`follow-drawings.ts`).
 * Runs in: Electron renderer, without the DOM.
 * Pattern: Command (STD-PAT-02).
 *
 * INVARIANT: every change that a person makes comes through `apply`, so that nothing is left out of the undo.
 */
import { createStore, type StoreApi } from 'zustand/vanilla';
import { createHistory, type Drawings, type Drawn } from './history.ts';
import { isWords } from './kinds.ts';
import type { Measurement } from './measurement.ts';

export interface DrawingsState extends Drawn {
  readonly canUndo: boolean;
  readonly canRedo: boolean;
}

export const NOTHING_DRAWN: DrawingsState = {
  committed: [],
  ownTypes: [],
  canUndo: false,
  canRedo: false,
};

/** One change, as one step of the undo. */
export interface DrawingsChange {
  /** The set after it, from the set before it; it changes nothing in place. */
  readonly recipe: (before: Drawn) => Drawn;
  /** Changes that follow each other at once with the same key are one step; without a key it stands alone. */
  readonly key?: string | null;
}

export interface DrawingsStore {
  readonly store: StoreApi<DrawingsState>;
  readonly apply: (change: DrawingsChange) => void;
  /**
   * Writes what no person changed, which the undo passes over: the ways found along roads, and a text that
   * was never written taken out.
   */
  readonly refine: (recipe: (before: Drawings) => Drawings) => void;
  /** Takes back the last change, or makes it again; a step that shows nothing is passed over. */
  readonly undo: () => void;
  readonly redo: () => void;
  /** Puts another set in the place of this one and forgets the steps before. */
  readonly replaceAll: (drawn: Drawn) => void;
  /** The number of a new drawing: never given twice, also not after an undo. */
  readonly newId: () => number;
  /** The types count for themselves, so that the first drawing is still number 1. */
  readonly newTypeId: () => number;
}

/** The list without texts that were never written, but that of `but`. */
export const withoutBlanks = (drawings: Drawings, but: number | null = null): Drawings =>
  drawings.filter((each) => !isWords(each.kind) || each.label.trim() !== '' || each.id === but);

/** Whether two lists are the same to the planner: what was found along roads is not a change. */
const isSameList = (a: Drawings, b: Drawings): boolean =>
  a.length === b.length &&
  a.every((one, i) => {
    const other = b[i];
    if (other === undefined || one === other) return other !== undefined;
    // One of the two may lack a key that says something of the other, such as that it is hidden.
    // SAFETY: the keys of a drawing are those of its type.
    const keys = Object.keys({ ...one, ...other }) as (keyof Measurement)[];
    return keys.every((key) => key === 'ways' || one[key] === other[key]);
  });

const largest = (items: readonly { readonly id: number }[], least: number): number =>
  items.reduce((most, { id }) => Math.max(most, id), least);

export function createDrawings(): DrawingsStore {
  const store = createStore<DrawingsState>()(() => NOTHING_DRAWN);
  const history = createHistory();
  let lastId = 0;
  let lastTypeId = 0;

  const write = ({ committed, ownTypes }: Drawn): void => {
    const [canUndo, canRedo] = [history.canUndo(), history.canRedo()];
    store.setState({ committed, ownTypes, canUndo, canRedo });
  };
  const present = (): Drawn => {
    const { committed, ownTypes } = store.getState();
    return { committed, ownTypes };
  };

  const step = (take: (now: Drawn) => Drawn | null): void => {
    const from = present();
    const isShown = ({ committed, ownTypes }: Drawn): boolean =>
      ownTypes !== from.ownTypes ||
      !isSameList(withoutBlanks(from.committed), withoutBlanks(committed));
    let now = from;
    let next = take(now);
    while (next !== null) {
      now = next;
      if (isShown(next)) break;
      next = take(now);
    }
    write({ ...now, committed: withoutBlanks(now.committed) });
  };

  return {
    store,
    apply({ recipe, key = null }) {
      const before = present();
      const after = recipe(before);
      const isSame =
        isSameList(before.committed, after.committed) && before.ownTypes === after.ownTypes;
      if (!isSame) history.record(before, key, performance.now());
      write(after);
    },
    refine(recipe) {
      store.setState(({ committed }) => ({ committed: recipe(committed) }));
    },
    undo() {
      step(history.undo);
    },
    redo() {
      step(history.redo);
    },
    replaceAll(drawn) {
      history.clear();
      lastId = largest(drawn.committed, lastId);
      lastTypeId = largest(drawn.ownTypes, lastTypeId);
      write(drawn);
    },
    newId() {
      lastId += 1;
      return lastId;
    },
    newTypeId() {
      lastTypeId += 1;
      return lastTypeId;
    },
  };
}
