/**
 * The unfinished file beside a target (M2 plan, T102).
 *
 * @remarks
 * Owns: its name, and that it is never a file which is there already.
 * Does not own: what is written, or giving it the name of the target.
 * Runs in: Electron main.
 */
import { open, type FileHandle } from 'node:fs/promises';

const TRIES = 100;

/**
 * Makes an empty file in the folder of `target`, so that the last step is a rename on one disk.
 *
 * @throws The file system's error, also when every name that is tried is taken.
 */
export async function openBeside(
  target: string,
): Promise<{ readonly file: FileHandle; readonly path: string }> {
  for (let i = 1; ; i += 1) {
    const path = i === 1 ? `${target}.part` : `${target}.${String(i)}.part`;
    try {
      return { file: await open(path, 'wx'), path };
    } catch (error) {
      const isTaken = error instanceof Error && 'code' in error && error.code === 'EEXIST';
      if (!isTaken || i === TRIES) throw error;
    }
  }
}
