/**
 * The drawings of a map and the planner's own types: the tools' way to the project that holds them (ADR-0074).
 *
 * @remarks
 * Owns: the present set, the numbers it gives out, the one way to change it, and which changes that follow
 * each other are one step of the undo.
 * Does not own: the steps themselves, which are those of the whole project (`entities/map-project`), the
 * form in which a drawing is saved (`drawings-part.ts`), what a change does (its caller's recipe, mostly
 * from `../lib/changes.ts`), what is chosen or under way (`measure-state.ts`) or how a drawing looks on the
 * map (`follow-drawings.ts`).
 * Runs in: Electron renderer, without the DOM.
 * Pattern: Command (STD-PAT-02).
 *
 * INVARIANT: every change that a person makes comes through `apply`, so that nothing is left out of the undo.
 */
import { createStore, type StoreApi } from 'zustand/vanilla';
import {
  createGroups,
  type Group,
  type Groups,
  type ProjectDocument,
} from '@/entities/map-project/index.ts';
import {
  DRAWINGS_PART,
  withoutBlanks,
  withoutWays,
  type Drawings,
  type Drawn,
  type DrawnInProject,
} from './drawings-part.ts';
import type { Measurement } from './measurement.ts';

export interface DrawingsState extends Drawn {
  /** The groups of the project, in the order of their list. */
  readonly groups: readonly Group[];
  /** Whether the project has a step to take back, of the drawings or of anything else. */
  readonly canUndo: boolean;
  readonly canRedo: boolean;
}

export const NOTHING_DRAWN: DrawingsState = {
  committed: [],
  ownTypes: [],
  groups: [],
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

/** Runs `write`, which puts in the set that an undo, a redo or the opening of a project brings. */
export type Restoring = (write: () => void, isOpened: boolean) => void;

export interface DrawingsStore {
  readonly store: StoreApi<DrawingsState>;
  /** The groups that the drawings are sorted into; the store tells of their changes too. */
  readonly groups: Groups;
  /** Runs changes of the drawings and of the groups as one step of the undo. */
  readonly inOneStep: (run: () => void) => void;
  readonly apply: (change: DrawingsChange) => void;
  /**
   * Writes what no person changed, which the undo passes over: the ways found along roads, and a text that
   * was never written taken out.
   */
  readonly refine: (recipe: (before: Drawings) => Drawings) => void;
  /** Says which pack is on the map: the ways that follow the roads of another are dropped. */
  readonly setPack: (contentHash: string) => void;
  /** Lets `restoring` change something else at the moment when a set from elsewhere is put in. */
  readonly onRestore: (restoring: Restoring) => void;
  /**
   * The number of a new drawing, or the first of `count` in a row: never given twice, also not after an
   * undo.
   */
  readonly newId: (count?: number) => number;
  /** The types count for themselves, so that the first drawing is still number 1. */
  readonly newTypeId: () => number;
}

/** Letters typed and a slider dragged are one change while no longer passes between two of them. */
const SAME_WITHIN_MS = 1_000;

/** Whether two lists are the same to the planner: what was found along roads is not a change. */
function isSameList(one: Drawings, other: Drawings): boolean {
  const [a, b] = [withoutBlanks(one), withoutBlanks(other)];
  return (
    a.length === b.length &&
    a.every((each, i) => {
      const its = b[i];
      if (its === undefined || each === its) return its !== undefined;
      // SAFETY: the keys of a drawing are those of its type.
      const keys = Object.keys({ ...each, ...its }) as (keyof Measurement)[];
      return keys.every(
        // A drawing that does not say whether it is hidden is shown.
        (key) => key === 'ways' || (each[key] ?? false) === (its[key] ?? false),
      );
    })
  );
}

/** The drawings of the project that `document` is the content of. */
export function createDrawings(document: ProjectDocument): DrawingsStore {
  const groups = createGroups(document);
  const read = (): DrawingsState => {
    const { committed, ownTypes } = document.get(DRAWINGS_PART);
    const { canUndo, canRedo } = document.store.getState();
    return { committed, ownTypes, groups: groups.list(), canUndo, canRedo };
  };
  const store = createStore<DrawingsState>()(read);
  let restoring: Restoring = (write) => {
    write();
  };
  let pack: string | null = null;
  /** What the project held when it was last looked at. */
  let seen = document.get(DRAWINGS_PART);
  let isWriting = false;

  /** Always tells who listens, since a change may leave the list as it is and yet end a choice. */
  const show = (): void => {
    store.setState(read());
  };
  const write = (act: () => void): void => {
    isWriting = true;
    try {
      act();
    } finally {
      isWriting = false;
    }
    seen = document.get(DRAWINGS_PART);
  };
  const onRoadsOf = (state: DrawnInProject): DrawnInProject =>
    pack === null || state.waysPack === pack
      ? state
      : { ...state, committed: withoutWays(state.committed), waysPack: pack };
  const checkWays = (): void => {
    write(() => {
      document.note(DRAWINGS_PART, onRoadsOf);
    });
  };

  document.store.subscribe(() => {
    if (isWriting) return;
    const now = document.get(DRAWINGS_PART);
    const { canUndo, canRedo, groups: before } = store.getState();
    const next = document.store.getState();
    if (now === seen) {
      const isOther = groups.list() !== before;
      if (isOther || canUndo !== next.canUndo || canRedo !== next.canRedo) show();
      return;
    }
    checkWays();
    restoring(show, next.work === 0);
  });

  const gestures = { key: '', atMs: Number.NEGATIVE_INFINITY, count: 0 };
  /** One name for the changes that are one step: the same key, with no pause between them. */
  const gestureOf = (key: string | null): string | undefined => {
    const now = performance.now();
    if (key !== gestures.key || now - gestures.atMs >= SAME_WITHIN_MS) gestures.count += 1;
    gestures.key = key ?? '';
    gestures.atMs = now;
    return key === null ? undefined : `drawings.${key}.${String(gestures.count)}`;
  };

  const count = (which: 'lastId' | 'lastTypeId', by = 1): number => {
    write(() => {
      document.note(DRAWINGS_PART, (state) => ({ ...state, [which]: state[which] + by }));
    });
    return document.get(DRAWINGS_PART)[which] - by + 1;
  };

  return {
    store,
    groups,
    inOneStep: document.inOneStep,
    apply({ recipe, key = null }) {
      const before = document.get(DRAWINGS_PART);
      const { committed, ownTypes } = recipe(before);
      const isSame = isSameList(before.committed, committed) && before.ownTypes === ownTypes;
      const put = (state: DrawnInProject): DrawnInProject => ({ ...state, committed, ownTypes });
      write(() => {
        if (isSame) document.note(DRAWINGS_PART, put);
        else document.change(DRAWINGS_PART, put, gestureOf(key));
      });
      show();
    },
    refine(recipe) {
      write(() => {
        document.note(DRAWINGS_PART, (state) => {
          const committed = recipe(state.committed);
          const isSame =
            committed.length === state.committed.length &&
            committed.every((each, i) => each === state.committed[i]);
          return isSame ? state : { ...state, committed };
        });
      });
      show();
    },
    setPack(contentHash) {
      if (contentHash === pack) return;
      pack = contentHash;
      const { committed } = store.getState();
      checkWays();
      if (document.get(DRAWINGS_PART).committed !== committed) show();
    },
    onRestore(next) {
      restoring = next;
    },
    newId: (by) => count('lastId', by),
    newTypeId: () => count('lastTypeId'),
  };
}
