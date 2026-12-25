/**
 * What the open project holds, and the one way to change it: undo and redo for all of it together
 * (`docs/plans/map-projects.md` section 4; `docs/progress/M2-structure.md` decisions 1 and 2).
 *
 * @remarks
 * Pattern: command with a recipe; a step keeps the states before and after it.
 * Owns: the state of every part, the list of steps, and what one step is.
 * Does not own: what a part holds (each part brings its own `ProjectPart`), saving (`map-project.ts`), or
 * what a person is doing at the moment: a selection or a half-drawn line is no part of a project.
 * Runs in: Electron renderer.
 *
 * INVARIANT: a state is never changed in place. A recipe gives a new one that shares what stayed the same,
 * so a step costs what changed and an undo is an exchange of references.
 */
import type { DataError, ProjectEntry, Result } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';

/** A part of a project: one entry of its file, and how its state becomes that entry and back. */
export interface ProjectPart<S> {
  /** The path of its entry, which also names the part. */
  readonly path: string;
  /** The state of a new project. */
  readonly empty: S;
  /** The entry that holds `state`; null for a state with nothing in it, which the file leaves out. */
  readonly write: (state: S) => ProjectEntry | null;
  readonly read: (data: Uint8Array) => Result<S, DataError>;
  /**
   * What an undo or a redo makes present, by default `restored`. A part with a counter of ids keeps the one
   * of `present`, so that no id is used twice; one with a view of the map keeps the view.
   */
  readonly settle?: (restored: S, present: S) => S;
}

/** A part whose state is not known where it is handled. */
export interface AnyProjectPart extends Pick<ProjectPart<never>, 'path' | 'write'> {
  readonly empty: unknown;
  readonly read: (data: Uint8Array) => Result<unknown, DataError>;
}

/** The states of the parts by their path. A part that is not in it is empty. */
export type PartStates = ReadonlyMap<string, unknown>;

interface Step {
  readonly before: PartStates;
  readonly after: PartStates;
  readonly gesture: string | undefined;
}

/** What the document tells whoever watches it. */
export interface DocumentState {
  readonly states: PartStates;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** Rises with every step, undo and redo, and not when only a view was noted. */
  readonly work: number;
}

/** The content of the open project. */
export interface ProjectDocument {
  readonly store: StoreApi<DocumentState>;
  readonly get: <S>(part: ProjectPart<S>) => S;
  /**
   * Changes a part, as one step. Changes with the same `gesture`, one after the other, are one step: a word
   * that is typed, or a slider that is drawn. A recipe that gives back what it got changes nothing.
   */
  readonly change: <S>(part: ProjectPart<S>, recipe: (state: S) => S, gesture?: string) => void;
  /** Runs changes of several parts, or several of one, as one step. */
  readonly inOneStep: (run: () => void) => void;
  /** Notes what is saved but is no step, such as where the map stands. */
  readonly note: <S>(part: ProjectPart<S>, recipe: (state: S) => S) => void;
  readonly undo: () => void;
  readonly redo: () => void;
  /** Makes `states` the content of another project; there is nothing to undo then. */
  readonly load: (states: PartStates) => void;
}

/** How many steps can be undone. */
const MOST_STEPS = 500;

/** Makes the document of a new project. */
export function createProjectDocument(): ProjectDocument {
  const store = createStore<DocumentState>()(() => ({
    states: new Map(),
    canUndo: false,
    canRedo: false,
    work: 0,
  }));
  /** The parts that were used, which know how to settle what an undo brings back. */
  const parts = new Map<string, ProjectPart<unknown>>();
  let done: readonly Step[] = [];
  let undone: readonly Step[] = [];
  /** The changes of `inOneStep` so far. */
  let gathered: { before: Map<string, unknown>; after: Map<string, unknown> } | null = null;

  function get<S>(part: ProjectPart<S>): S {
    // SAFETY: a path has one part, and only that part's recipes and its `read` write under it.
    parts.set(part.path, part as unknown as ProjectPart<unknown>);
    const { states } = store.getState();
    return states.has(part.path) ? (states.get(part.path) as S) : part.empty;
  }

  function put(states: PartStates, isWork: boolean): void {
    const now = store.getState();
    store.setState({
      states: new Map([...now.states, ...states]),
      canUndo: done.length > 0,
      canRedo: undone.length > 0,
      work: now.work + (isWork ? 1 : 0),
    });
  }

  function take(step: Step): void {
    const last = done.at(-1);
    const isMore =
      step.gesture !== undefined && last?.gesture === step.gesture && undone.length === 0;
    done = isMore
      ? [
          ...done.slice(0, -1),
          {
            before: new Map([...step.before, ...last.before]),
            after: new Map([...last.after, ...step.after]),
            gesture: step.gesture,
          },
        ]
      : [...done, step].slice(-MOST_STEPS);
    undone = [];
  }

  /** Puts the states of a step back, each settled with what is present. */
  function restore(states: PartStates): void {
    const present = store.getState().states;
    const settled = [...states].map(([path, restored]) => {
      const part = parts.get(path);
      const now = present.has(path) ? present.get(path) : part?.empty;
      return [path, part?.settle?.(restored, now) ?? restored] as const;
    });
    put(new Map(settled), true);
  }

  return {
    store,
    get,
    change(part, recipe, gesture) {
      const before = get(part);
      const after = recipe(before);
      if (after === before) return;
      const { path } = part;
      if (gathered === null) {
        take({ before: new Map([[path, before]]), after: new Map([[path, after]]), gesture });
      } else {
        if (!gathered.before.has(path)) gathered.before.set(path, before);
        gathered.after.set(path, after);
      }
      put(new Map([[path, after]]), true);
    },
    inOneStep(run) {
      if (gathered !== null) {
        run();
        return;
      }
      const mine = { before: new Map<string, unknown>(), after: new Map<string, unknown>() };
      gathered = mine;
      try {
        run();
      } finally {
        gathered = null;
        // Also when `run` failed half way: what it did can then be undone.
        if (mine.after.size > 0) {
          take({ ...mine, gesture: undefined });
          put(new Map(), false);
        }
      }
    },
    note(part, recipe) {
      const before = get(part);
      const after = recipe(before);
      if (after !== before) put(new Map([[part.path, after]]), false);
    },
    undo() {
      const step = done.at(-1);
      if (step === undefined) return;
      done = done.slice(0, -1);
      undone = [...undone, step];
      restore(step.before);
    },
    redo() {
      const step = undone.at(-1);
      if (step === undefined) return;
      undone = undone.slice(0, -1);
      done = [...done, step];
      restore(step.after);
    },
    load(states) {
      done = [];
      undone = [];
      store.setState({ states, canUndo: false, canRedo: false, work: 0 });
    },
  };
}
