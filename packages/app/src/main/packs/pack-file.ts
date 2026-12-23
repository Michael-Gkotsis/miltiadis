/**
 * Opens one file of a pack folder for reading, and nothing outside that folder.
 *
 * @remarks
 * Owns: `openPackFile`: the real path, the containment test, the regular-file test and the open.
 * Does not own: which names are opened (`read-manifest.ts`, `open-pack.ts`) or closing the handle
 * (the caller).
 * Runs in: Electron main.
 *
 * SECURITY: a pack comes from another person's machine. A name that leads out of the folder by a
 * symbolic link is refused before it is opened, and a name that is not a regular file is never
 * opened, so a pipe or a device cannot stall main. The open follows no link at the last segment and
 * does not block, where the system has those flags.
 */
import { constants } from 'node:fs';
import { open, realpath, stat, type FileHandle } from 'node:fs/promises';
import { join } from 'node:path';
import { err, ok, type Result } from '@miltiadis/domain';
import { isInside } from '../protocol/is-inside.ts';

/** `fs.promises.open` for reading; a test passes its own to watch the handles. */
export type OpenFile = (path: string, flags: number) => Promise<FileHandle>;

/** The adapter over `node:fs`. */
export const openFile: OpenFile = (path, flags) => open(path, flags);

/** An open file of a pack, with its size at the time of the open. */
export interface PackFile {
  readonly handle: FileHandle;
  readonly bytes: number;
}

/** `outside`: the name leads out of the pack folder. `missing`: there is no readable file. */
export type PackFileFault = 'missing' | 'outside';

// Windows has neither `O_NOFOLLOW` nor `O_NONBLOCK`; the constants are undefined there.
const FLAGS =
  constants.O_RDONLY |
  ((constants.O_NOFOLLOW as number | undefined) ?? 0) |
  ((constants.O_NONBLOCK as number | undefined) ?? 0);

/** The codes of a file that is not there or may not be read. Anything else is thrown. */
const ABSENT = new Set([
  'ENOENT',
  'ENOTDIR',
  'ELOOP',
  'ENAMETOOLONG',
  'EINVAL',
  'EACCES',
  'EPERM',
  'EISDIR',
]);

/** True when `error` says that a path leads to nothing this process may read. */
export function isAbsent(error: unknown): boolean {
  return error instanceof Error && 'code' in error && ABSENT.has(String(error.code));
}

/**
 * Opens `name` in `realDir`, a folder whose symbolic links are resolved. A failure that is not about
 * the file, such as too many open files, is thrown as it is.
 */
export async function openPackFile(
  realDir: string,
  name: string,
  openPath: OpenFile,
): Promise<Result<PackFile, PackFileFault>> {
  let handle: FileHandle;
  try {
    const real = await realpath(join(realDir, name));
    if (!isInside(realDir, real)) return err('outside');
    if (!(await stat(real)).isFile()) return err('missing');
    handle = await openPath(real, FLAGS);
  } catch (error) {
    if (isAbsent(error)) return err('missing');
    throw error;
  }
  try {
    const info = await handle.stat();
    if (info.isFile()) return ok({ handle, bytes: info.size });
  } catch (error) {
    await handle.close();
    throw error;
  }
  await handle.close();
  return err('missing');
}
