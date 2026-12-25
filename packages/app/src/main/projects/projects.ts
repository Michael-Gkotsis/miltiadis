/**
 * What main does with projects for the window: the store in the application's folder, together with the
 * project file that a planner saved somewhere (`docs/plans/map-projects.md` section 4).
 *
 * @remarks
 * Owns: which file belongs to a project and whether it has the present state, when that file is written,
 * and where a deleted project goes.
 * Does not own: the store (`project-store.ts`), the bytes of the file (`project-file.ts`), the dialogs (the
 * composition root passes them) or the channels (`../ipc/handlers/projects.ts`).
 * Runs in: Electron main.
 *
 * INVARIANT: a file that somebody else changed since it was read or written here is replaced only when the
 * planner said so. Work is never only in the file: the store has it first.
 */
import { mkdir, readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import {
  canonicalJson,
  ok,
  projectEntryFacts,
  Sha256Hex,
  sha256,
  toHex,
  writeProjectManifest,
  type DataError,
  type Project,
  type Result,
} from '@miltiadis/domain';
import * as z from 'zod/mini';
import { fileNameOf } from '../export/save-file.ts';
import { diskSteps, writeWhole } from './disk-steps.ts';
import {
  digestOfFile,
  PROJECT_FILE_ENDING,
  readProjectFile,
  writeProjectFile,
} from './project-file.ts';
import {
  createProjectStore,
  type OpenedProject,
  type ProjectStore,
  type ProjectStoreDeps,
} from './project-store.ts';

/** What `createProjects` takes from outside. */
export interface ProjectsDeps extends ProjectStoreDeps {
  readonly appVersion: string;
  /** Asks the person where to save; `null` when they cancel. */
  readonly chooseTarget: (suggestedName: string) => Promise<string | null>;
  /** Asks the person for a project file; `null` when they cancel. */
  readonly chooseFile: () => Promise<string | null>;
  /** Moves a file or folder to the recycle bin of the system. */
  readonly trash: (path: string) => Promise<void>;
}

/** The project file of a project. */
export interface ProjectFileFacts {
  /** Its name, without the folder. */
  readonly name: string;
  /** Whether it holds the present state of the project. */
  readonly isCurrent: boolean;
  /** Whether it is gone, or was changed by somebody else since it was read or written here. */
  readonly isForeign: boolean;
}

/** A project that was opened, with its file; `file` is null for one that was never saved to a file. */
export interface OpenedWithFile extends OpenedProject {
  readonly file: ProjectFileFacts | null;
  /** Whether the application had another state of it, which is a version now. */
  readonly hasReplaced: boolean;
}

/** How "Save" ended. `foreign`: the file is not the one that was written last, so nothing was written. */
export type SaveOutcome = 'saved' | 'cancelled' | 'foreign';

/** The projects, as the window uses them. */
export interface Projects extends Pick<
  ProjectStore,
  | 'list'
  | 'create'
  | 'save'
  | 'keepVersion'
  | 'versions'
  | 'goBack'
  | 'renameVersion'
  | 'deleteVersion'
> {
  readonly open: (uid: string) => Promise<Result<OpenedWithFile, DataError>>;
  /** Asks for a project file and opens it; `null` when the person cancels. */
  readonly openFile: () => Promise<Result<OpenedWithFile, DataError> | null>;
  /** Makes a project of its own from version `n` of the open one, and opens it. */
  readonly openVersion: (n: number, name: string) => Promise<Result<OpenedWithFile, DataError>>;
  /** Writes the open project to its file. It asks for a place the first time, and when `isElsewhere`. */
  readonly saveFile: (how: {
    readonly isElsewhere: boolean;
    /** Whether a file that somebody else changed may be replaced. */
    readonly mayReplace: boolean;
  }) => Promise<{ readonly outcome: SaveOutcome; readonly file: ProjectFileFacts | null }>;
  /** Moves a project to the recycle bin as a project file; its versions are removed. */
  readonly remove: (uid: string) => Promise<void>;
  /** Writes the file of the open project, if it has one, and closes the project. */
  readonly close: () => Promise<void>;
}

/** Which file a project was saved to, kept in the folder of the project. */
const Link = z.strictObject({
  kind: z.literal('project-link'),
  schemaVersion: z.literal(1),
  path: z.string(),
  /** Of the bytes of the file, as it was read or written last. */
  fileSha256: Sha256Hex,
  /** Of the manifest of the state that it holds. */
  manifestSha256: Sha256Hex,
});
type Link = z.infer<typeof Link>;

const LINK = 'file.json';

const digestOf = ({ head, entries }: Project): string =>
  toHex(sha256(writeProjectManifest(head, entries.map(projectEntryFacts))));

/** Makes the projects over `deps.root`. */
export function createProjects(deps: ProjectsDeps): Projects {
  const { root, now, appVersion, chooseTarget, chooseFile, trash, steps = diskSteps } = deps;
  const store = createProjectStore(deps);
  const linkOf = (uid: string): string => join(root, uid, LINK);

  async function readLink(uid: string): Promise<Link | null> {
    const text = await readFile(linkOf(uid), 'utf8').catch(() => null);
    if (text === null) return null;
    try {
      const read = Link.safeParse(JSON.parse(text));
      return read.success ? read.data : null;
    } catch {
      return null; // cut short while it was written: the project then has no file, and "Save" asks
    }
  }

  async function writeLink(
    uid: string,
    link: Pick<Link, 'path' | 'fileSha256' | 'manifestSha256'>,
  ) {
    await writeWhole(
      steps,
      linkOf(uid),
      canonicalJson({ kind: 'project-link', schemaVersion: 1, ...link } satisfies Link),
    );
  }

  async function factsOf(project: Project): Promise<ProjectFileFacts | null> {
    const link = await readLink(project.head.uid);
    if (link === null) return null;
    return {
      name: basename(link.path),
      isCurrent: link.manifestSha256 === digestOf(project),
      isForeign: (await digestOfFile(link.path)) !== link.fileSha256,
    };
  }

  async function writeTo(path: string, project: Project): Promise<void> {
    const fileSha256 = await writeProjectFile(
      path,
      project,
      { appVersion, savedAtMs: now() },
      steps,
    );
    await writeLink(project.head.uid, { path, fileSha256, manifestSha256: digestOf(project) });
  }

  /** Brings the file of the open project up to date before the project is left. */
  async function leave(): Promise<void> {
    const project = await store.present();
    if (project === null) return;
    const file = await factsOf(project);
    const link = await readLink(project.head.uid);
    if (file === null || link === null || file.isCurrent || file.isForeign) return;
    // A folder that is gone or full keeps nobody from leaving: the store has the work, and the next
    // opening says that the file is behind.
    await writeTo(link.path, project).catch(() => undefined);
  }

  async function open(
    uid: string,
    hasReplaced = false,
  ): Promise<Result<OpenedWithFile, DataError>> {
    const read = await store.open(uid);
    if (!read.ok) return read;
    return ok({ ...read.value, file: await factsOf(read.value.project), hasReplaced });
  }

  return {
    list: store.list,
    save: store.save,
    keepVersion: store.keepVersion,
    versions: store.versions,
    goBack: store.goBack,
    renameVersion: store.renameVersion,
    deleteVersion: store.deleteVersion,
    async create(head, entries) {
      await leave();
      return store.create(head, entries);
    },
    async open(uid) {
      await leave();
      return open(uid);
    },
    async openFile() {
      const path = await chooseFile();
      if (path === null) return null;
      // Before the file is read, because it may be the one of the project that is left.
      await leave();
      const read = await readProjectFile(path);
      if (!read.ok) return read;
      const fileSha256 = await digestOfFile(path);
      const project = read.value;
      const brought = await store.bringIn(project);
      if (!brought.ok) return brought;
      const { uid } = project.head;
      if (fileSha256 !== null) {
        await writeLink(uid, { path, fileSha256, manifestSha256: digestOf(project) });
      }
      return open(uid, brought.value === 'replaced');
    },
    async openVersion(n, name) {
      const read = await store.readVersion(n);
      if (!read.ok) return read;
      await leave();
      const { head, entries } = read.value;
      return open(await store.create({ ...head, name }, entries));
    },
    async saveFile({ isElsewhere, mayReplace }) {
      const project = await store.present();
      if (project === null) return { outcome: 'cancelled', file: null };
      const file = await factsOf(project);
      const link = isElsewhere ? null : await readLink(project.head.uid);
      if (link !== null && file?.isForeign === true && !mayReplace) {
        // One that is only gone is written again without a question.
        if ((await digestOfFile(link.path)) !== null) return { outcome: 'foreign', file };
      }
      const suggested = fileNameOf(project.head.name, PROJECT_FILE_ENDING);
      const path = link?.path ?? (await chooseTarget(suggested));
      if (path === null) return { outcome: 'cancelled', file };
      await writeTo(path, project);
      return { outcome: 'saved', file: await factsOf(project) };
    },
    remove: (uid) =>
      store.read(uid).then((read) =>
        store.remove(uid, async (folder) => {
          // One that cannot be read goes as the folder it is, so that nothing is lost for good.
          if (!read.ok) return trash(folder);
          const bin = join(root, 'removed');
          await mkdir(bin, { recursive: true, mode: 0o700 });
          const file = join(bin, fileNameOf(read.value.head.name, PROJECT_FILE_ENDING));
          await writeProjectFile(file, read.value, { appVersion, savedAtMs: now() }, steps);
          await trash(file);
        }),
      ),
    async close() {
      await leave();
      await store.close();
    },
  };
}
