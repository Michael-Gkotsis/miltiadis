/**
 * The handlers of the `projects:*` channels (`docs/plans/map-projects.md`).
 *
 * @remarks
 * Owns: the answers of the channels and the codes of a refusal.
 * Does not own: the projects (`../../projects/`), the schemas (`../../../ipc-contract/projects.ts`) or the
 * sender check (`../register.ts`).
 * Runs in: Electron main.
 */
import { err, ok, type DataError, type Project, type Result } from '@miltiadis/domain';
import type { IpcError } from '../../../ipc-contract/errors.ts';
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
  type OpenedProject,
  type ProjectErrorCode,
} from '../../../ipc-contract/projects.ts';
import type { OpenedWithFile, Projects } from '../../projects/projects.ts';
import type { RegisterChannel } from '../register.ts';

const failed = (code: IpcError['code']): Result<never, IpcError> =>
  err({ code, message: `projects: ${code}` });

const NO_SPACE = new Set(['ENOSPC', 'EDQUOT']);

/** What the file system said, as a code. A bug, which has no code of the system, is thrown on. */
function notWritten(error: unknown): Result<never, IpcError> {
  if (!(error instanceof Error) || !('syscall' in error) || !('code' in error)) throw error;
  return failed(NO_SPACE.has(String(error.code)) ? 'project.no-space' : 'project.not-saved');
}

const REFUSALS = new Set<string>([
  'project.missing',
  'project.newer-schema',
] satisfies ProjectErrorCode[]);

const refused = ({ code }: DataError): Result<never, IpcError> =>
  failed(REFUSALS.has(code) ? (code as ProjectErrorCode) : 'project.invalid');

const contentOf = ({ head: { name, marking, pack }, entries }: Project) => ({
  head: { name, marking, pack },
  // Copies, so that the message holds plain arrays whatever main read them into.
  entries: entries.map((entry) => ({ ...entry, data: new Uint8Array(entry.data) })),
});

function opened(read: Result<OpenedWithFile, DataError>): Result<OpenedProject, IpcError> {
  if (!read.ok) return refused(read.error);
  const { project, savedAtMs, isOlder, hasReplaced, file } = read.value;
  return ok({
    uid: project.head.uid,
    ...contentOf(project),
    savedAtMs,
    isOlder,
    hasReplaced,
    file,
  });
}

const itemsOf = (
  entries: readonly { readonly path: string; readonly items: number | null }[],
): { path: string; items: number | null }[] => entries.map(({ path, items }) => ({ path, items }));

/** Registers the channels of the projects. */
export function registerProjectHandlers(
  register: RegisterChannel,
  { projects, now }: { readonly projects: Projects; readonly now: () => number },
): void {
  register(projectsList, async () =>
    ok({
      rows: (await projects.list()).map(({ uid, savedAtMs, manifest, versions }) => ({
        uid,
        savedAtMs,
        versions,
        about: manifest && {
          name: manifest.name,
          pack: manifest.pack,
          items: itemsOf(manifest.entries),
        },
      })),
    }),
  );
  register(projectsCreate, ({ head, entries }) =>
    projects.create(head, entries).then((uid) => ok({ uid }), notWritten),
  );
  register(projectsOpen, async ({ uid }) => opened(await projects.open(uid)));
  register(projectsOpenFile, () =>
    projects
      .openFile()
      .then((read) => (read === null ? failed('user.cancelled') : opened(read)), notWritten),
  );
  register(projectsAutosave, ({ uid, ...change }) =>
    projects
      .save(uid, change)
      .then(
        (isSaved) => (isSaved ? ok({ savedAtMs: now() }) : failed('project.missing')),
        notWritten,
      ),
  );
  register(projectsSaveFile, (how) => projects.saveFile(how).then(ok, notWritten));
  register(projectsRemove, async ({ uid }) => {
    await projects.remove(uid);
    return ok({});
  });
  register(projectsVersions, async () =>
    ok({
      rows: (await projects.versions()).map(({ n, savedAtMs, name, entries }) => ({
        n,
        savedAtMs,
        name,
        items: entries && itemsOf(entries),
      })),
    }),
  );
  register(projectsKeepVersion, ({ name }) =>
    projects.keepVersion(name).then(() => ok({}), notWritten),
  );
  register(projectsChangeVersion, ({ n, change }) =>
    (change.kind === 'remove'
      ? projects.deleteVersion(n)
      : projects.renameVersion(n, change.name)
    ).then(() => ok({}), notWritten),
  );
  register(projectsGoBack, async ({ n }) => {
    const read = await projects.goBack(n);
    return read.ok ? ok(contentOf(read.value)) : refused(read.error);
  });
  register(projectsOpenVersion, async ({ n, name }) => opened(await projects.openVersion(n, name)));
}
