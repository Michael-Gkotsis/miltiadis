/**
 * The open project: its document, saved by itself after every change, and the ways to open another one
 * (`docs/plans/map-projects.md` sections 4 and 5).
 *
 * @remarks
 * Owns: when a change is saved, which entries are sent, what is known of the last save, and that a project
 * is never left before its last change is on the disk.
 * Does not own: the content and undo (`document.ts`), the disk (main, over `shared/api`), or anything on
 * screen.
 * Runs in: Electron renderer.
 *
 * A project comes to be with the first change that is work. Until then there is none, so that looking at a
 * pack leaves nothing behind.
 */
import {
  err,
  ok,
  savedText,
  withNamedGroups,
  type ProjectEntry,
  type ProjectHead,
  type Result,
} from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { IpcError, OpenedProject, ProjectFileFacts, Projects } from '@/shared/api/index.ts';
import {
  createProjectDocument,
  type AnyProjectPart,
  type PartStates,
  type ProjectDocument,
  type ProjectPart,
} from './document.ts';

/** The name and the marking of the project, which can be undone like the rest. */
export interface ProjectTitle {
  readonly name: string;
  readonly marking: string;
}

/** The terrain pack that a project names. */
export type ProjectPack = ProjectHead['pack'];

/** The title as a part of the document. It lies in the manifest and not in an entry of its own. */
export const TITLE: ProjectPart<ProjectTitle> = {
  path: 'manifest.json',
  empty: { name: '', marking: '' },
  write: () => null,
  read: () => ok(TITLE.empty),
};

/** How the last change stands. */
export type SaveState =
  | { readonly kind: 'nothing' }
  | { readonly kind: 'saving' }
  | { readonly kind: 'saved'; readonly atMs: number }
  /** It is tried again by itself. */
  | { readonly kind: 'failed'; readonly code: IpcError['code'] };

/** What the window shows of the project beside its content. */
export interface MapProjectState {
  /** Null while nothing was drawn or kept yet. */
  readonly uid: string | null;
  /** Rises when another content was opened, and not when a new project got its uid. */
  readonly openings: number;
  /** The pack of the last work; looking at the project on another pack does not change it. */
  readonly pack: ProjectPack;
  /** The pack that it named when it was opened; null for a new project. */
  readonly openedWith: ProjectPack;
  readonly save: SaveState;
  /** The project file; null for none. What it says of being current is of the last opening or saving. */
  readonly file: ProjectFileFacts;
  /** The last state was damaged and an older one was opened. */
  readonly isOlder: boolean;
  /** A file brought another state than the application had, which is a version now. */
  readonly hasReplaced: boolean;
}

type Reply<T> = Result<T, IpcError>;

/** The open project. No call rejects. */
export interface MapProject {
  readonly store: StoreApi<MapProjectState>;
  readonly document: ProjectDocument;
  /** Tells which pack is on the map: the next work is saved with it. */
  readonly setPack: (pack: ProjectPack) => void;
  /** Whether work is not on the disk yet; where the map stands and what is looked at is no work. */
  readonly isWorkBehind: () => boolean;
  /** Saves what is not saved yet and waits for it. */
  readonly flush: () => Promise<Reply<null>>;
  /** Leaves the project for an empty one. */
  readonly startNew: () => Promise<Reply<null>>;
  readonly open: (uid: string) => Promise<Reply<null>>;
  readonly openFile: () => Promise<Reply<null>>;
  readonly openVersion: (n: number, name: string) => Promise<Reply<null>>;
  readonly goBack: (n: number) => Promise<Reply<null>>;
  /** Saves to the project file; the answer says how it ended. */
  readonly saveFile: (how: {
    readonly isElsewhere: boolean;
    readonly mayReplace: boolean;
  }) => Promise<Reply<'saved' | 'cancelled' | 'foreign'>>;
  /** Ends the saving by itself. What is not saved yet is lost, so `flush` comes first. */
  readonly destroy: () => void;
}

/** A change waits this long for more, so it is on the disk within a second. */
const SAVE_AFTER_MS = 500;
const TRY_AGAIN_MS = 5000;
/** The most letters of a name and of a marking that a project takes. */
const TITLE_LETTERS = 400;

const NONE: MapProjectState = {
  uid: null,
  openings: 0,
  pack: null,
  openedWith: null,
  save: { kind: 'nothing' },
  file: null,
  isOlder: false,
  hasReplaced: false,
};

/** Makes the project of a window, empty, out of `parts`. */
export function createMapProject(projects: Projects, parts: readonly AnyProjectPart[]): MapProject {
  const document = createProjectDocument();
  const store = createStore<MapProjectState>()(() => NONE);
  // SAFETY: each part is only ever given the state that the document holds under its own path.
  const all = parts as unknown as readonly ProjectPart<unknown>[];
  /** The states that are on the disk, and the count of the work in them. */
  let saved: { readonly states: PartStates; readonly work: number };
  /** The parts that only this opening made, out of an older project; they are sent with the next save. */
  let owed: ReadonlySet<string> = new Set();
  const forget = (): void => {
    const { states, work } = document.store.getState();
    saved = { states, work };
  };
  forget();
  let onMap: ProjectPack = null;
  let timer: number | undefined;
  let underWay: Promise<Reply<null>> | null = null;

  const isBehind = (): boolean => {
    const { states, work } = document.store.getState();
    // A view alone makes no project.
    if (store.getState().uid === null) return work !== saved.work;
    return [...states].some(([path, state]) => saved.states.get(path) !== state);
  };

  const isWorkBehind = (): boolean => document.store.getState().work !== saved.work;

  const later = (afterMs: number): void => {
    timer ??= window.setTimeout(() => {
      timer = undefined;
      void save();
    }, afterMs);
  };

  async function send(): Promise<Reply<null>> {
    const { states, work } = document.store.getState();
    const { uid } = store.getState();
    const entries: ProjectEntry[] = [];
    const removed: string[] = [];
    for (const part of all) {
      const state = states.get(part.path);
      const isSaved = saved.states.get(part.path) === state && !owed.has(part.path);
      if (state === undefined || (uid !== null && isSaved)) continue;
      const entry = part.write(state);
      if (entry !== null) {
        // What could not be read again must never take the place of what can.
        if (!part.read(entry.data).ok) return err({ code: 'project.invalid', message: part.path });
        entries.push(entry);
      } else if (uid !== null) removed.push(part.path);
    }
    const isWork = uid === null || work !== saved.work;
    const pack = (isWork ? onMap : null) ?? store.getState().pack;
    const { name, marking } = document.get(TITLE);
    const head = {
      name: savedText(name, TITLE_LETTERS),
      marking: savedText(marking, TITLE_LETTERS),
      pack,
    };
    // SAFETY: an entry is written by its part into memory of its own, never into shared memory.
    const sent = entries as (ProjectEntry & { data: Uint8Array<ArrayBuffer> })[];
    store.setState({ save: { kind: 'saving' } });
    const reply =
      uid === null
        ? await projects.create({ head, entries: sent })
        : await projects.autosave({ uid, head, entries: sent, removed, isWork });
    if (!reply.ok) return reply;
    saved = { states, work };
    owed = new Set();
    const { file } = store.getState();
    store.setState({
      ...('uid' in reply.value ? { uid: reply.value.uid } : {}),
      pack,
      save: { kind: 'saved', atMs: Date.now() },
      file: file && { ...file, isCurrent: false },
    });
    return ok(null);
  }

  /** Saves until nothing is behind, one save at a time. */
  async function save(): Promise<Reply<null>> {
    while (underWay !== null) await underWay;
    if (!isBehind()) return ok(null);
    window.clearTimeout(timer);
    timer = undefined;
    const reply = await alone(send);
    if (!reply.ok) {
      later(TRY_AGAIN_MS);
      store.setState({ save: { kind: 'failed', code: reply.error.code } });
      return reply;
    }
    return isBehind() ? save() : reply;
  }

  /** Runs `work` with no save beside it. What it throws is a refusal, so that the next save still comes. */
  async function alone(work: () => Promise<Reply<null>>): Promise<Reply<null>> {
    while (underWay !== null) await underWay;
    underWay = (async () => {
      try {
        return await work();
      } catch (error) {
        return err({ code: 'project.invalid', message: String(error) });
      }
    })();
    const reply = await underWay;
    underWay = null;
    return reply;
  }

  /** Saves, then runs `work`, in which main turns to another content: no save may fall in between. */
  async function leave(work: () => Promise<Reply<null>>): Promise<Reply<null>> {
    const left = await save();
    return left.ok ? alone(work) : left;
  }

  const stopWatching = document.store.subscribe(() => {
    const { kind } = store.getState().save;
    if (isBehind()) {
      later(SAVE_AFTER_MS);
      // At once, so that nothing says "saved" of work that is not; a view alone is not worth a word.
      if (isWorkBehind() && kind !== 'failed') store.setState({ save: { kind: 'saving' } });
    } else if (kind === 'saving' && underWay === null) {
      // An undo came back to what is on the disk.
      store.setState({ save: { kind: 'saved', atMs: Date.now() } });
    }
  });

  /** The states in `entries`; an entry of a part that is not known here stays with main. */
  function statesOf(opened: Pick<OpenedProject, 'head' | 'entries'>): Reply<PartStates> {
    const { name, marking } = opened.head;
    const entries = withNamedGroups(opened.entries);
    const states = new Map<string, unknown>([[TITLE.path, { name, marking }]]);
    for (const part of all) {
      const entry = entries.find(({ path }) => path === part.path);
      if (entry === undefined) continue;
      const read = part.read(entry.data);
      if (!read.ok) return err({ code: 'project.invalid', message: part.path });
      states.set(part.path, read.value);
    }
    return ok(states);
  }

  /** `entries` are those on the disk. The groups that an older project only names go with its next save. */
  function show(
    states: PartStates,
    state: Partial<MapProjectState>,
    entries: readonly ProjectEntry[] = [],
  ): void {
    // First the content: whoever hears of the other project finds what it holds.
    document.load(states);
    forget();
    const named = withNamedGroups(entries).filter((entry) => !entries.includes(entry));
    // With the drawings, whose ids are those of these groups: neither goes without the other.
    owed = new Set(named.length === 0 ? [] : ['drawings.json', ...named.map(({ path }) => path)]);
    store.setState({ ...NONE, ...state, openings: store.getState().openings + 1 });
  }

  /** Leaves the present project once it is saved, for the one that `ask` gives. */
  const become = (ask: () => Promise<Reply<OpenedProject>>): Promise<Reply<null>> =>
    leave(async () => {
      const { uid: left } = store.getState();
      const reply = await ask();
      if (!reply.ok) return reply;
      const states = statesOf(reply.value);
      if (!states.ok) return states;
      if (isWorkBehind()) {
        // Work that was done meanwhile belongs to the project on the screen, so that one stays.
        const again = left === null ? ok(null) : await projects.open(left);
        return again.ok
          ? err({ code: 'user.cancelled', message: 'work was done meanwhile' })
          : again;
      }
      const { uid, head, savedAtMs, file, isOlder, hasReplaced } = reply.value;
      const now = {
        uid,
        pack: head.pack,
        openedWith: head.pack,
        save: { kind: 'saved', atMs: savedAtMs },
        file,
        isOlder,
        hasReplaced,
      } as const;
      show(states.value, now, reply.value.entries);
      return ok(null);
    });

  return {
    store,
    document,
    setPack(pack) {
      onMap = pack;
    },
    isWorkBehind,
    flush: save,
    startNew: () =>
      leave(() => {
        show(new Map(), {});
        return Promise.resolve(ok(null));
      }),
    open: (uid) => become(() => projects.open(uid)),
    openFile: () => become(() => projects.openFile()),
    openVersion: (n, name) => become(() => projects.openVersion(n, name)),
    goBack: (n) =>
      leave(async () => {
        const reply = await projects.goBack(n);
        if (!reply.ok) return reply;
        const states = statesOf(reply.value);
        if (!states.ok) return states;
        const { uid, file } = store.getState();
        const now = {
          uid,
          pack: reply.value.head.pack,
          save: { kind: 'saved', atMs: Date.now() },
          file: file && { ...file, isCurrent: false },
        } as const;
        show(states.value, now, reply.value.entries);
        return ok(null);
      }),
    async saveFile(how) {
      const first = await save();
      if (!first.ok) return first;
      const reply = await projects.saveFile(how);
      if (!reply.ok) return reply;
      store.setState({ file: reply.value.file });
      return ok(reply.value.outcome);
    },
    destroy() {
      window.clearTimeout(timer);
      stopWatching();
    },
  };
}
