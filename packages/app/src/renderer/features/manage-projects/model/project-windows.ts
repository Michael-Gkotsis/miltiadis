/**
 * What a planner does with whole projects: finding, opening, copying, naming and removing them, their
 * versions, and the file (`docs/plans/map-projects.md` sections 4 and 5).
 *
 * @remarks
 * Owns: which window is open, the lists it shows, one action at a time with the reason of a refusal, and
 * keeping the application open until the last change is on the disk.
 * Does not own: the content of the open project and saving it (`entities/map-project`), the disk and the
 * dialogs for files (main), or anything on screen (`../ui/`).
 * Runs in: Electron renderer.
 */
import { err, savedText, type Result } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { TITLE, type MapProject, type ProjectTitle } from '@/entities/map-project/index.ts';
import { shortcutOf } from '@/shared/lib/index.ts';
import type { IpcError, ProjectRow, Projects, ProjectVersionRow } from '@/shared/api/index.ts';

/** The window over the workspace. */
export type ProjectWindow =
  | { readonly kind: 'projects' }
  /** The name and the marking. */
  | { readonly kind: 'details' }
  | { readonly kind: 'remove-project'; readonly row: ProjectRow }
  /** A name for the present state, or another one for a version. */
  | { readonly kind: 'name-version'; readonly version: ProjectVersionRow | null }
  | { readonly kind: 'remove-version'; readonly version: ProjectVersionRow }
  /** The file is not the one that was read or written here. */
  | { readonly kind: 'foreign-file' }
  /** The application is asked to close and the last change cannot be saved. */
  | { readonly kind: 'not-saved' };

type Code = IpcError['code'];

/** A list from main: null while it is read. */
export type Listed<T> = readonly T[] | 'failed' | null;

export interface ProjectWindowsState {
  readonly window: ProjectWindow | null;
  readonly projects: Listed<ProjectRow>;
  readonly isVersionsShown: boolean;
  readonly versions: Listed<ProjectVersionRow>;
  readonly isBusy: boolean;
  /** Why the last action did not come about, until the next one. */
  readonly refusal: Code | null;
}

/** The actions. None rejects; one that is asked for while another runs is dropped. */
export interface ProjectWindows {
  readonly store: StoreApi<ProjectWindowsState>;
  readonly project: MapProject;
  readonly show: (window: ProjectWindow) => void;
  readonly hide: () => void;
  readonly forgetRefusal: () => void;
  readonly showVersions: (isShown: boolean) => void;
  readonly startNew: () => Promise<void>;
  readonly open: (uid: string) => Promise<void>;
  /** Opens the project that was saved last, when nothing was done yet: once, at the start. */
  readonly openLast: () => Promise<void>;
  readonly openFile: () => Promise<void>;
  /** Makes a project named `name` from the project `uid`, and opens it. */
  readonly duplicate: (uid: string, name: string) => Promise<void>;
  /** Moves the project to the recycle bin. */
  readonly remove: (uid: string) => Promise<void>;
  readonly setTitle: (title: ProjectTitle) => void;
  readonly keepVersion: (name: string) => Promise<void>;
  readonly renameVersion: (n: number, name: string) => Promise<void>;
  readonly removeVersion: (n: number) => Promise<void>;
  readonly goBack: (n: number) => Promise<void>;
  readonly openVersion: (n: number, name: string) => Promise<void>;
  readonly saveFile: (isElsewhere?: boolean, mayReplace?: boolean) => Promise<void>;
  /** Closes the application although the last change is not saved. */
  readonly closeAnyway: () => void;
  /** Holds the closing of the application until the last change is saved, and keeps its page. Returns the stop. */
  readonly guardClosing: () => () => void;
}

/** The text that is saved for what was typed: one form for each letter, no blanks round it, not too long. */
const typed = (text: string): string => savedText(text.normalize('NFC').trim(), 400);

type Reply<T = unknown> = Result<T, IpcError>;

/** Makes the actions on `project` and on the others that `projects` holds. */
export function createProjectWindows(projects: Projects, project: MapProject): ProjectWindows {
  const store = createStore<ProjectWindowsState>()(() => ({
    window: null,
    projects: null,
    isVersionsShown: false,
    versions: null,
    isBusy: false,
    refusal: null,
  }));
  let mayClose = false;

  async function readProjects(): Promise<void> {
    const reply = await projects.list();
    store.setState({ projects: reply.ok ? reply.value.rows : 'failed' });
  }

  async function readVersions(): Promise<void> {
    const { uid } = project.store.getState();
    if (uid === null) {
      store.setState({ versions: [] });
      return;
    }
    const reply = await projects.versions();
    // Another project was opened meanwhile, which asks for its own.
    if (project.store.getState().uid !== uid) return;
    store.setState({ versions: reply.ok ? reply.value.rows : 'failed' });
  }

  /** Runs one action and reads the lists on the screen again; true when it came about. */
  async function act(work: () => Promise<Reply>): Promise<boolean> {
    if (store.getState().isBusy) return false;
    store.setState({ isBusy: true, refusal: null });
    const reply = await work();
    const isRefused = !reply.ok && reply.error.code !== 'user.cancelled';
    store.setState({ isBusy: false, refusal: isRefused ? reply.error.code : null });
    if (store.getState().window?.kind === 'projects') await readProjects();
    if (store.getState().isVersionsShown) await readVersions();
    return reply.ok;
  }

  const hide = (): void => {
    store.setState({ window: null, refusal: null });
  };

  /** Runs one action, after which its window has done its work. */
  async function finish(work: () => Promise<Reply>): Promise<void> {
    if (await act(work)) hide();
  }

  /** Saves first, so that what main does next starts from what is on the screen. */
  const onSaved = async (work: () => Promise<Reply>): Promise<Reply> => {
    const saved = await project.flush();
    return saved.ok ? work() : saved;
  };

  const show = (window: ProjectWindow): void => {
    store.setState({ window, refusal: null });
    if (window.kind === 'projects') void readProjects();
  };

  return {
    store,
    project,
    show,
    hide,
    forgetRefusal() {
      store.setState({ refusal: null });
    },
    showVersions(isVersionsShown) {
      store.setState({ isVersionsShown, ...(isVersionsShown ? { versions: null } : {}) });
      if (isVersionsShown) void act(project.flush);
    },
    startNew: () => finish(project.startNew),
    open: (uid) => finish(() => project.open(uid)),
    async openLast() {
      const reply = await projects.list();
      const last = reply.ok ? reply.value.rows[0] : undefined;
      if (last === undefined || project.isWorkBehind()) return;
      if (await act(() => project.open(last.uid))) return;
      // Something was drawn meanwhile: that is the project now, and the last one is in the list.
      if (store.getState().refusal !== null) {
        store.setState({ window: { kind: 'projects' } });
        await readProjects();
      }
    },
    openFile: () => finish(project.openFile),
    duplicate: (uid, name) =>
      finish(async () => {
        if (uid !== project.store.getState().uid) {
          const opened = await project.open(uid);
          if (!opened.ok) return opened;
        }
        // Main copies a version, with the entries that this application does not know.
        const kept = await onSaved(() => projects.keepVersion(null));
        if (!kept.ok) return kept;
        const versions = await projects.versions();
        if (!versions.ok) return versions;
        const [latest] = versions.value.rows;
        return latest === undefined
          ? err({ code: 'project.missing', message: 'no version' })
          : project.openVersion(latest.n, typed(name));
      }),
    async remove(uid) {
      const isDone = await act(async () => {
        if (uid === project.store.getState().uid) {
          const left = await project.startNew();
          if (!left.ok) return left;
        }
        return projects.remove(uid);
      });
      if (isDone) show({ kind: 'projects' });
    },
    setTitle({ name, marking }) {
      const next = { name: typed(name), marking: typed(marking) };
      project.document.change(TITLE, (now) =>
        now.name === next.name && now.marking === next.marking ? now : next,
      );
      hide();
    },
    keepVersion: (name) => finish(() => onSaved(() => projects.keepVersion(typed(name)))),
    renameVersion: (n, name) =>
      finish(() => projects.changeVersion(n, { kind: 'name', name: typed(name) })),
    removeVersion: (n) => finish(() => projects.changeVersion(n, { kind: 'remove' })),
    async goBack(n) {
      await act(() => project.goBack(n));
    },
    openVersion: (n, name) => finish(() => project.openVersion(n, typed(name))),
    async saveFile(isElsewhere = false, mayReplace = false) {
      const how: { outcome?: 'saved' | 'cancelled' | 'foreign' } = {};
      await act(async () => {
        const reply = await project.saveFile({ isElsewhere, mayReplace });
        if (reply.ok) how.outcome = reply.value;
        return reply;
      });
      if (how.outcome === 'foreign') show({ kind: 'foreign-file' });
      else if (how.outcome === 'saved' && store.getState().window?.kind === 'foreign-file') hide();
    },
    closeAnyway() {
      mayClose = true;
      window.close();
    },
    guardClosing() {
      const hold = (event: BeforeUnloadEvent): void => {
        if (mayClose) return;
        if (!project.isWorkBehind()) {
          // Where the map stands is sent on the way out; main saves it before it ends.
          void project.flush();
          return;
        }
        // Electron shows no question of its own: the window simply stays.
        event.preventDefault();
        const stay = (refusal: Code): void => {
          store.setState({ window: { kind: 'not-saved' }, refusal });
        };
        void project.flush().then(
          (saved) => {
            if (saved.ok) window.close();
            else stay(saved.error.code);
          },
          () => {
            stay('project.invalid');
          },
        );
      };
      /**
       * The keys that load the page again or close the window, here through the hidden menu of Electron.
       * `docs/design/keys.md` keeps them without use, so that a slip or a habit does no harm: a reload would
       * take the undo away, and with work that is not saved yet it could not be told from closing.
       */
      const stayOnPage = (event: KeyboardEvent): void => {
        const { ctrlKey, metaKey, code, key } = event;
        // The menu goes by the letter that the layout gives a key, or by its place where that is no Latin one.
        const letter = /^[a-z]$/i.test(key) ? key.toLowerCase() : code.slice(-1).toLowerCase();
        const isKeptFree = (ctrlKey || metaKey) && ['r', 'w', 'q'].includes(letter);
        // The shortcuts go by the place: on a French keyboard undo is on the key with the W, and stays there.
        if ((isKeptFree && shortcutOf(event) === null) || code === 'F5') event.preventDefault();
      };
      window.addEventListener('beforeunload', hold);
      // Before all other listeners, so that a window or a text field that is open does not hold it back.
      window.addEventListener('keydown', stayOnPage, true);
      return () => {
        window.removeEventListener('beforeunload', hold);
        window.removeEventListener('keydown', stayOnPage, true);
      };
    },
  };
}
