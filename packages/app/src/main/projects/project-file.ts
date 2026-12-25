/**
 * The project file `<name>.miltiadis` on the planner's disk: reading one, and writing one whole
 * (`docs/plans/map-projects.md` sections 2 and 4).
 *
 * @remarks
 * Owns: the zip around the entries, the limits of it, and that a file on the disk is replaced in one step.
 * Does not own: what the entries hold (`@miltiadis/domain`), where the file lies (`projects.ts`), or
 * the projects in the application's folder (`project-store.ts`).
 * Runs in: Electron main.
 *
 * SECURITY: a project file comes from another person's machine. It is read by the guarded reader
 * `../storage/zip.ts`, entry by entry within a limit for each and for all, and nothing is unpacked to disk.
 */
import { open, readFile } from 'node:fs/promises';
import {
  canonicalJson,
  DataError,
  err,
  readProject,
  sha256,
  toHex,
  writeProject,
  type Project,
  type Result,
} from '@miltiadis/domain';
import { zipStore } from '../diagnostics/zip-store.ts';
import { listZip, readEntry, ZipEntryError } from '../storage/zip.ts';
import { writeWhole, type DiskSteps } from './disk-steps.ts';

/** The ending of a project file, without the dot. */
export const PROJECT_FILE_ENDING = 'miltiadis';

/** UNITS: bytes. The largest entry that a manifest may state, and the most of a whole project. */
const MAX_ENTRY_BYTES = 64 * 1024 * 1024;
const MAX_PROJECT_BYTES = 256 * 1024 * 1024;

/** Every entry has this date, so that one project gives one list of entries. */
const ENTRY_DATE_MS = new Date(1980, 0, 1).getTime();

const refused = (reason: string): Result<never, DataError> =>
  err(new DataError('project.invalid', undefined, { data: { reason } }));

/** SHA-256 of the file at `path`, or null when there is none that can be read. */
export async function digestOfFile(path: string): Promise<string | null> {
  const bytes = await readFile(path).catch(() => null);
  return bytes === null ? null : toHex(sha256(bytes));
}

/** Reads the project file at `path`. */
export async function readProjectFile(path: string): Promise<Result<Project, DataError>> {
  const handle = await open(path, 'r');
  try {
    const info = await handle.stat();
    if (!info.isFile()) return refused('no-file');
    const list = await listZip(handle, info.size);
    if (!list.ok) return refused(list.error);
    const files = new Map<string, Uint8Array>();
    let total = 0;
    for (const entry of list.value) {
      total += entry.bytes;
      if (entry.bytes > MAX_ENTRY_BYTES || total > MAX_PROJECT_BYTES) return refused('too-large');
      const chunks: Uint8Array[] = [];
      for await (const chunk of readEntry(handle, entry, new AbortController().signal)) {
        chunks.push(chunk);
      }
      files.set(entry.name, Buffer.concat(chunks));
    }
    return readProject(files);
  } catch (error) {
    if (error instanceof ZipEntryError) return refused('damaged');
    throw error;
  } finally {
    await handle.close();
  }
}

/** Writes `project` to `path` in one step; gives the SHA-256 of the file. */
export async function writeProjectFile(
  path: string,
  { head, entries }: Project,
  { appVersion, savedAtMs }: { readonly appVersion: string; readonly savedAtMs: number },
  steps: DiskSteps,
): Promise<string> {
  const meta = canonicalJson({ kind: 'project-meta', schemaVersion: 1, appVersion, savedAtMs });
  const files = [...writeProject(head, entries), ['meta.json', meta] as const];
  const zip = zipStore(
    files.map(([name, data]) => ({ name, data })),
    ENTRY_DATE_MS,
    { isDeflated: true },
  );
  await writeWhole(steps, path, zip);
  return toHex(sha256(zip));
}
