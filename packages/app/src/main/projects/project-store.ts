/**
 * The projects in the application's folder: the present state of each, saved after every change, and its
 * versions (`docs/plans/map-projects.md` sections 4 and 5; ADR-0075).
 *
 * @remarks
 * Owns: the folder of a project, the order of the steps of a save, what is opened when the last save was
 * cut short or a file is damaged, making and keeping versions, and removing what nothing names any more.
 * Does not own: what a project holds (`@miltiadis/domain`), the project file that a planner saves, or when
 * a change is saved (the window).
 * Runs in: Electron main.
 *
 * INVARIANT: at every moment one state on the disk is whole: `head.json`, or `head.next.json` between the
 * two renames, or `head.previous.json`. An entry is on the disk before a state names it, and no entry is
 * removed while a state that cannot be read may name it.
 *
 * SECURITY: the window names a project by its uid, which is checked to be 32 hexadecimal digits before it
 * becomes a path. What lies in the folder is read like a file from elsewhere: sizes, digests and schemas.
 */
import { mkdir, readdir, readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import {
  canonicalJson,
  DataError,
  err,
  InvariantError,
  ok,
  parseProjectManifest,
  parseProjectState,
  projectEntryFacts,
  PROJECT_MANIFEST_MAX_BYTES,
  readProject,
  sha256,
  toHex,
  writeProjectManifest,
  type Project,
  type ProjectEntry,
  type ProjectEntryFacts,
  type ProjectHead,
  type ProjectManifest,
  type ProjectState,
  type Result,
} from '@miltiadis/domain';
import { diskSteps, writeWhole, type DiskSteps } from './disk-steps.ts';
import { versionsToDrop } from './kept-versions.ts';

/** What the store takes from outside. */
export interface ProjectStoreDeps {
  /** The folder that holds one folder for each project. */
  readonly root: string;
  readonly now: () => number;
  /** 32 random hexadecimal digits. */
  readonly newUid: () => string;
  readonly steps?: DiskSteps;
}

/** A project as the list shows it. */
export interface ProjectListing {
  readonly uid: string;
  readonly savedAtMs: number;
  /** Null when its present state cannot be read as it is; opening it says why, or mends it. */
  readonly manifest: ProjectManifest | null;
  readonly versions: number;
}

/** A project that was opened. */
export interface OpenedProject {
  readonly project: Project;
  readonly savedAtMs: number;
  /** Whether the last state was damaged and this is one from before it. */
  readonly isOlder: boolean;
}

/** A version of a project. */
export interface ProjectVersion {
  readonly n: number;
  readonly savedAtMs: number;
  /** Null for one that the application made by itself. */
  readonly name: string | null;
  /** The entries that it holds; null when its manifest cannot be read. */
  readonly entries: readonly ProjectEntryFacts[] | null;
}

/** What a save changes. Entries that are not named stay as they are. */
export interface ProjectChange {
  readonly head: Omit<ProjectHead, 'uid'>;
  readonly entries: readonly ProjectEntry[];
  /** Paths of the entries that are gone. */
  readonly removed: readonly string[];
  /** False when only the view of the map moved, which is no reason to keep a version. */
  readonly isWork: boolean;
}

/** The store. One project is open at a time, and the calls run one after the other. */
export interface ProjectStore {
  /** Every project, the last saved first. */
  readonly list: () => Promise<readonly ProjectListing[]>;
  /** Makes a project and opens it; gives its uid. */
  readonly create: (
    head: Omit<ProjectHead, 'uid'>,
    entries: readonly ProjectEntry[],
  ) => Promise<string>;
  /** Closes the open project and opens `uid`; one that is refused leaves the other open. */
  readonly open: (uid: string) => Promise<Result<OpenedProject, DataError>>;
  /**
   * Opens `project`, which comes from a project file. When the store has the project already and in another
   * state, that state is kept as a version.
   */
  readonly bringIn: (project: Project) => Promise<Result<'same' | 'new' | 'replaced', DataError>>;
  /** The open project as it was saved last; null when none is open. */
  readonly present: () => Promise<Project | null>;
  /** The project `uid` as it was saved last, without opening it. */
  readonly read: (uid: string) => Promise<Result<Project, DataError>>;
  /** Runs `discard`, which puts the project elsewhere, then removes its folder with every version. */
  readonly remove: (uid: string, discard: (folder: string) => Promise<void>) => Promise<void>;
  /**
   * Saves a change of the open project, which has to be `uid`. When the promise is fulfilled with true, the
   * change is on the disk; with false another project is open, and nothing was written.
   */
  readonly save: (uid: string, change: ProjectChange) => Promise<boolean>;
  /** Keeps the present state of the open project as a version, with a name or as an automatic one. */
  readonly keepVersion: (name: string | null) => Promise<void>;
  /** The versions of the open project, the latest first. */
  readonly versions: () => Promise<readonly ProjectVersion[]>;
  readonly readVersion: (n: number) => Promise<Result<Project, DataError>>;
  /** Makes version `n` the present state, after keeping what is present as a version. */
  readonly goBack: (n: number) => Promise<Result<Project, DataError>>;
  readonly renameVersion: (n: number, name: string | null) => Promise<void>;
  readonly deleteVersion: (n: number) => Promise<void>;
  /** Keeps a version of the work since the last one and removes what nothing names. */
  readonly close: () => Promise<void>;
}

const HEAD = 'head.json';
const NEXT = 'head.next.json';
const PREVIOUS = 'head.previous.json';
const OBJECTS = 'objects';
const VERSIONS = 'versions';
const UID = /^[0-9a-f]{32}$/;
const VERSION_FILE = /^([1-9]\d{0,8})\.json$/;
/** After how much time with work an automatic version is made. */
const VERSION_EVERY_MS = 30 * 60_000;
/** After how many saves the entries that nothing names any more are removed. */
const PRUNE_EVERY = 100;

/** The project that is open. */
interface Open {
  readonly uid: string;
  readonly folder: string;
  /** Digest of its manifest. */
  manifest: string;
  facts: ReadonlyMap<string, ProjectEntryFacts>;
  /** Digests whose files were read or written whole since the project was opened. */
  readonly held: Set<string>;
  /** Whether `head.json` may take the place of the state before it. */
  isHeadWhole: boolean;
  hasWork: boolean;
  versionAtMs: number;
  savesSincePrune: number;
}

const isMissing = (error: unknown): boolean =>
  error instanceof Error &&
  'code' in error &&
  (error.code === 'ENOENT' || error.code === 'ENOTDIR');

/** The bytes of `path`, or null when there is no such file. */
async function readOrNull(path: string): Promise<Uint8Array | null> {
  try {
    return await readFile(path);
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

const damaged = (reason: string): Result<never, DataError> =>
  err(new DataError('project.invalid', undefined, { data: { reason } }));

/** The state in `file`; null when there is none. */
async function readState(file: string): Promise<Result<ProjectState, DataError> | null> {
  const bytes = await readOrNull(file);
  return bytes === null ? null : parseProjectState(bytes);
}

/** The bytes that `digest` names, when they are there and are the ones. */
async function readObject(
  folder: string,
  digest: string,
  most: number,
): Promise<Uint8Array | null> {
  const path = join(folder, OBJECTS, digest);
  const info = await stat(path).catch((error: unknown) => {
    if (isMissing(error)) return null;
    throw error;
  });
  if (info === null || info.size > most) return null;
  const bytes = await readOrNull(path);
  return bytes !== null && toHex(sha256(bytes)) === digest ? bytes : null;
}

async function readManifest(
  folder: string,
  digest: string,
): Promise<Result<{ bytes: Uint8Array; manifest: ProjectManifest }, DataError>> {
  const bytes = await readObject(folder, digest, PROJECT_MANIFEST_MAX_BYTES);
  if (bytes === null) return damaged('digest');
  const read = parseProjectManifest(bytes);
  return read.ok ? ok({ bytes, manifest: read.value }) : read;
}

/** The project that the manifest `digest` describes, with every entry read and checked. */
async function readWhole(folder: string, digest: string): Promise<Result<Project, DataError>> {
  const read = await readManifest(folder, digest);
  if (!read.ok) return read;
  const files = new Map([['manifest.json', read.value.bytes]]);
  for (const { path, sha256: of, bytes } of read.value.manifest.entries) {
    const data = await readObject(folder, of, bytes);
    if (data !== null) files.set(path, data);
  }
  return readProject(files);
}

/** The names in `folder`; none when there is no such folder. */
async function namesIn(folder: string): Promise<string[]> {
  try {
    return await readdir(folder);
  } catch (error) {
    if (isMissing(error)) return [];
    throw error;
  }
}

/** The numbers of the versions below `folder`, the latest first. */
async function versionNumbers(folder: string): Promise<number[]> {
  const names = await namesIn(join(folder, VERSIONS));
  return names
    .flatMap((name) => VERSION_FILE.exec(name)?.[1] ?? [])
    .map(Number)
    .sort((a, b) => b - a);
}

const versionFile = (folder: string, n: number): string =>
  join(folder, VERSIONS, `${String(n)}.json`);

/** Makes the store over `root`, which need not exist yet. */
export function createProjectStore({
  root,
  now,
  newUid,
  steps = diskSteps,
}: ProjectStoreDeps): ProjectStore {
  let current: Open | null = null;
  let last: Promise<unknown> = Promise.resolve();

  /** Runs `work` after all that was asked for before it. */
  function inTurn<T>(work: () => Promise<T>): Promise<T> {
    const run = last.then(work);
    last = run.catch(() => undefined);
    return run;
  }

  function opened(): Open {
    if (current === null) throw new InvariantError('project-store.none-open');
    return current;
  }

  function folderOf(uid: string): string {
    if (!UID.test(uid)) throw new InvariantError('project-store.bad-uid');
    return join(root, uid);
  }

  const stateBytes = (manifest: string, name: string | null): Uint8Array =>
    canonicalJson({
      kind: 'project-state',
      schemaVersion: 1,
      savedAtMs: now(),
      name,
      manifest,
    } satisfies ProjectState);

  /** Writes `data` under its `digest`, unless it is known to lie there whole. */
  async function writeObject(
    { folder, held }: Open,
    digest: string,
    data: Uint8Array,
  ): Promise<void> {
    if (held.has(digest)) return;
    const path = join(folder, OBJECTS, digest);
    await writeWhole(steps, path, data);
    held.add(digest);
  }

  /** Makes `manifest` the present state. */
  async function writeHead(project: Open, manifest: string): Promise<void> {
    const file = (name: string): string => join(project.folder, name);
    await steps.write(file(NEXT), stateBytes(manifest, null));
    if (project.isHeadWhole) {
      await steps.rename(file(HEAD), file(PREVIOUS));
      project.isHeadWhole = false;
    }
    await steps.rename(file(NEXT), file(HEAD));
    project.isHeadWhole = true;
    project.manifest = manifest;
  }

  async function writeVersion(project: Open, name: string | null): Promise<void> {
    const { folder, manifest } = project;
    const latest = (await versionNumbers(folder))[0] ?? 0;
    const before = latest === 0 ? null : await readState(versionFile(folder, latest));
    if (name !== null || before?.ok !== true || before.value.manifest !== manifest) {
      const file = versionFile(folder, latest + 1);
      await writeWhole(steps, file, stateBytes(manifest, name));
    }
    project.hasWork = false;
    project.versionAtMs = now();
    const ages = [];
    for (const n of await versionNumbers(folder)) {
      const state = await readState(versionFile(folder, n));
      if (state?.ok === true) ages.push({ n, ...state.value });
    }
    for (const n of versionsToDrop(ages, now())) await rm(versionFile(folder, n));
  }

  async function saveChange(
    project: Open,
    { head, entries, removed, isWork }: ProjectChange,
  ): Promise<void> {
    const facts = new Map(project.facts);
    for (const path of removed) facts.delete(path);
    for (const entry of entries) {
      const fact = projectEntryFacts(entry);
      await writeObject(project, fact.sha256, entry.data);
      facts.set(entry.path, fact);
    }
    const bytes = writeProjectManifest({ ...head, uid: project.uid }, [...facts.values()]);
    const manifest = toHex(sha256(bytes));
    await writeObject(project, manifest, bytes);
    await writeHead(project, manifest);
    project.facts = facts;
    project.savesSincePrune += 1;
    project.hasWork ||= isWork;
    if (project.hasWork && now() - project.versionAtMs >= VERSION_EVERY_MS) {
      await writeVersion(project, null);
    }
    if (project.savesSincePrune >= PRUNE_EVERY) await prune(project);
  }

  function begin(uid: string, folder: string): Open {
    return {
      uid,
      folder,
      manifest: '',
      facts: new Map(),
      held: new Set(),
      isHeadWhole: false,
      hasWork: false,
      versionAtMs: now(),
      savesSincePrune: 0,
    };
  }

  /** Notes that `manifest` and the entries it names were read whole. */
  function hold(project: Open, manifest: string, { entries }: Project): void {
    project.facts = new Map(entries.map((entry) => [entry.path, projectEntryFacts(entry)]));
    project.held.add(manifest);
    for (const { sha256: digest } of project.facts.values()) project.held.add(digest);
  }

  /** The latest whole state of the project `uid`, and which of the files held it. */
  async function findWhole(
    uid: string,
  ): Promise<Result<{ project: Project; state: ProjectState; from: number }, DataError>> {
    const folder = folderOf(uid);
    let first: Result<never, DataError> | null = null;
    const kept = await versionNumbers(folder);
    const files = [HEAD, NEXT, PREVIOUS].map((name) => join(folder, name));
    for (const [i, file] of [...files, ...kept.map((n) => versionFile(folder, n))].entries()) {
      const state = await readState(file);
      if (state === null) continue;
      const read = state.ok ? await readWhole(folder, state.value.manifest) : state;
      if (state.ok && read.ok) {
        return ok({ project: read.value, state: state.value, from: i });
      }
      if (read.ok) continue;
      // A newer application wrote it: nothing older is opened in its place, and nothing is written.
      if (read.error.code === 'project.newer-schema') return read;
      first ??= read;
    }
    return first ?? err(new DataError('project.missing'));
  }

  async function openProject(uid: string): Promise<Result<OpenedProject, DataError>> {
    const found = await findWhole(uid);
    if (!found.ok) return found;
    const { project: content, state, from } = found.value;
    const project = begin(uid, folderOf(uid));
    await makeFolders(project.folder);
    // The last save was cut short between its two renames, or its result was damaged since.
    if (from === 1) await steps.rename(join(project.folder, NEXT), join(project.folder, HEAD));
    project.isHeadWhole = from <= 1;
    project.manifest = state.manifest;
    hold(project, state.manifest, content);
    current = project;
    return ok({ project: content, savedAtMs: state.savedAtMs, isOlder: from > 1 });
  }

  async function makeFolders(folder: string): Promise<void> {
    for (const name of [OBJECTS, VERSIONS]) {
      await mkdir(join(folder, name), { recursive: true, mode: 0o700 });
    }
  }

  /** Makes the folder of `uid` where it is missing, and the content of `project` its present state. */
  async function start(
    uid: string,
    { head, entries }: Pick<ProjectChange, 'head' | 'entries'>,
  ): Promise<void> {
    const project = begin(uid, folderOf(uid));
    await makeFolders(project.folder);
    await saveChange(project, { head, entries, removed: [], isWork: true });
    current = project;
  }

  /** Makes `content` the present state of `project`, after keeping what is present as a version. */
  async function replace(project: Open, { head, entries }: Project): Promise<void> {
    await writeVersion(project, null);
    const removed = [...project.facts.keys()];
    await saveChange(project, { head, entries, removed, isWork: true });
  }

  /**
   * Removes the objects that no state names; none, when a newer application wrote a state. What is damaged
   * names nothing that could be opened again.
   */
  async function prune(project: Open): Promise<void> {
    const { folder, held } = project;
    project.savesSincePrune = 0;
    const named = new Set<string>();
    const files = [HEAD, PREVIOUS].map((name) => join(folder, name));
    const versions = (await versionNumbers(folder)).map((n) => versionFile(folder, n));
    for (const file of [...files, ...versions]) {
      const state = await readState(file);
      if (state === null) continue;
      const read = state.ok ? await readManifest(folder, state.value.manifest) : state;
      if (!state.ok || !read.ok) {
        if (!read.ok && read.error.code === 'project.newer-schema') return;
        continue;
      }
      named.add(state.value.manifest);
      for (const { sha256: digest } of read.value.manifest.entries) named.add(digest);
    }
    for (const name of await readdir(join(folder, OBJECTS))) {
      if (named.has(name)) continue;
      held.delete(name);
      await rm(join(folder, OBJECTS, name));
    }
  }

  async function closeProject(): Promise<void> {
    if (current === null) return;
    const project = current;
    if (project.hasWork) await writeVersion(project, null);
    current = null;
    await prune(project);
  }

  async function readKept({ folder }: Open, n: number): Promise<Result<Project, DataError>> {
    const state = await readState(versionFile(folder, n));
    if (state === null) return err(new DataError('project.missing'));
    return state.ok ? readWhole(folder, state.value.manifest) : state;
  }

  return {
    list: () =>
      inTurn(async () => {
        const names = await namesIn(root);
        const found: ProjectListing[] = [];
        for (const uid of names.filter((name) => UID.test(name))) {
          const folder = join(root, uid);
          let state: Awaited<ReturnType<typeof readState>> = null;
          for (const name of [HEAD, NEXT, PREVIOUS]) state ??= await readState(join(folder, name));
          // Nothing was ever saved: the application ended while it made the folder.
          if (state === null) continue;
          const read = state.ok ? await readManifest(folder, state.value.manifest) : null;
          found.push({
            uid,
            savedAtMs: state.ok ? state.value.savedAtMs : 0,
            manifest: read?.ok === true ? read.value.manifest : null,
            versions: (await versionNumbers(folder)).length,
          });
        }
        return found.sort((a, b) => b.savedAtMs - a.savedAtMs || (a.uid < b.uid ? -1 : 1));
      }),
    create: (head, entries) =>
      inTurn(async () => {
        await closeProject();
        const uid = newUid();
        await start(uid, { head, entries });
        return uid;
      }),
    open: (uid) =>
      inTurn(async () => {
        // The project that is open stays open when the other one cannot be.
        const found = await findWhole(uid);
        if (!found.ok) return found;
        await closeProject();
        return openProject(uid);
      }),
    bringIn: (project) =>
      inTurn(async () => {
        const { uid } = project.head;
        const found = await findWhole(uid);
        if (!found.ok && found.error.code === 'project.newer-schema') return found;
        await closeProject();
        if (!found.ok) {
          await start(uid, project);
          return ok('new');
        }
        const again = await openProject(uid);
        if (!again.ok) return again;
        const facts = project.entries.map(projectEntryFacts);
        const manifest = toHex(sha256(writeProjectManifest(project.head, facts)));
        const open = opened();
        if (open.manifest === manifest) return ok('same');
        await replace(open, project);
        return ok('replaced');
      }),
    present: () =>
      inTurn(async () => {
        if (current === null) return null;
        const read = await readWhole(current.folder, current.manifest);
        if (!read.ok) throw read.error;
        return read.value;
      }),
    read: (uid) =>
      inTurn(async () => {
        const found = await findWhole(uid);
        return found.ok ? ok(found.value.project) : found;
      }),
    remove: (uid, discard) =>
      inTurn(async () => {
        const folder = folderOf(uid);
        await discard(folder);
        if (current?.uid === uid) current = null;
        await rm(folder, { recursive: true, force: true });
      }),
    save: (uid, change) =>
      inTurn(async () => {
        if (current?.uid !== uid) return false;
        await saveChange(current, change);
        return true;
      }),
    keepVersion: (name) => inTurn(() => writeVersion(opened(), name)),
    versions: () =>
      inTurn(async () => {
        const { folder } = opened();
        const found: ProjectVersion[] = [];
        for (const n of await versionNumbers(folder)) {
          const state = await readState(versionFile(folder, n));
          if (state?.ok !== true) continue;
          const { savedAtMs, name, manifest } = state.value;
          const read = await readManifest(folder, manifest);
          found.push({ n, savedAtMs, name, entries: read.ok ? read.value.manifest.entries : null });
        }
        return found;
      }),
    readVersion: (n) => inTurn(() => readKept(opened(), n)),
    goBack: (n) =>
      inTurn(async () => {
        const project = opened();
        const read = await readKept(project, n);
        if (!read.ok) return read;
        await replace(project, read.value);
        return read;
      }),
    renameVersion: (n, name) =>
      inTurn(async () => {
        const file = versionFile(opened().folder, n);
        const state = await readState(file);
        if (state?.ok !== true) throw new InvariantError('project-store.no-version');
        await writeWhole(steps, file, canonicalJson({ ...state.value, name }));
      }),
    deleteVersion: (n) => inTurn(() => rm(versionFile(opened().folder, n), { force: true })),
    close: () => inTurn(closeProject),
  };
}
