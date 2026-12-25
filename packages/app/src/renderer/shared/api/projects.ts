/**
 * The projects over the bridge (`docs/plans/map-projects.md`).
 *
 * @remarks
 * Owns: `createIpcProjects`, the typed calls of the `projects:*` channels.
 * Does not own: the channels (`ipc-contract/`), when a change is saved or what a project holds.
 * Runs in: Electron renderer.
 */
import type { RequestOf } from '../../../ipc-contract/define-channel.ts';
import type { IpcReply } from '../../../ipc-contract/errors.ts';
import {
  projectsAutosave,
  projectsChangeVersion,
  projectsCreate,
  projectsGoBack,
  projectsKeepVersion,
  projectsList,
  projectsOpen,
  projectsOpenFile,
  projectsOpenVersion,
  projectsRemove,
  projectsSaveFile,
  projectsVersions,
  type ProjectChange,
} from '../../../ipc-contract/projects.ts';
import type { Bridge } from '../../../preload/bridge.ts';
import { receive } from './receive.ts';

/** The projects of the application's folder, and the files they are saved to. */
export interface Projects {
  readonly list: () => Promise<IpcReply<typeof projectsList>>;
  /** Makes a project and opens it. */
  readonly create: (
    project: RequestOf<typeof projectsCreate>,
  ) => Promise<IpcReply<typeof projectsCreate>>;
  readonly open: (uid: string) => Promise<IpcReply<typeof projectsOpen>>;
  /** Main asks for a project file; `user.cancelled` without one. */
  readonly openFile: () => Promise<IpcReply<typeof projectsOpenFile>>;
  /** Answers when the change of the open project is on the disk. */
  readonly autosave: (change: ProjectChange) => Promise<IpcReply<typeof projectsAutosave>>;
  readonly saveFile: (
    how: RequestOf<typeof projectsSaveFile>,
  ) => Promise<IpcReply<typeof projectsSaveFile>>;
  readonly remove: (uid: string) => Promise<IpcReply<typeof projectsRemove>>;
  readonly versions: () => Promise<IpcReply<typeof projectsVersions>>;
  readonly keepVersion: (name: string | null) => Promise<IpcReply<typeof projectsKeepVersion>>;
  readonly changeVersion: (
    n: number,
    change: RequestOf<typeof projectsChangeVersion>['change'],
  ) => Promise<IpcReply<typeof projectsChangeVersion>>;
  readonly goBack: (n: number) => Promise<IpcReply<typeof projectsGoBack>>;
  readonly openVersion: (n: number, name: string) => Promise<IpcReply<typeof projectsOpenVersion>>;
}

/**
 * Makes the projects that talk to main through `bridge`; without one it reads the window's. They are no part
 * of `createApi`, so that their schemas load with the project and not with the page.
 */
export function createIpcProjects(
  { projects }: Pick<Bridge, 'projects'> = window.bridge,
): Projects {
  return {
    list: () => receive(projectsList, () => projects.list()),
    create: ({ head, entries }) => receive(projectsCreate, () => projects.create(head, entries)),
    open: (uid) => receive(projectsOpen, () => projects.open(uid)),
    openFile: () => receive(projectsOpenFile, () => projects.openFile()),
    autosave: (change) => receive(projectsAutosave, () => projects.autosave(change)),
    saveFile: ({ isElsewhere, mayReplace }) =>
      receive(projectsSaveFile, () => projects.saveFile(isElsewhere, mayReplace)),
    remove: (uid) => receive(projectsRemove, () => projects.remove(uid)),
    versions: () => receive(projectsVersions, () => projects.versions()),
    keepVersion: (name) => receive(projectsKeepVersion, () => projects.keepVersion(name)),
    changeVersion: (n, change) =>
      receive(projectsChangeVersion, () => projects.changeVersion(n, change)),
    goBack: (n) => receive(projectsGoBack, () => projects.goBack(n)),
    openVersion: (n, name) => receive(projectsOpenVersion, () => projects.openVersion(n, name)),
  };
}
