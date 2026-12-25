/**
 * The two steps by which the store of projects changes the disk, each of them whole or not at all.
 *
 * @remarks
 * Owns: writing a file so that it is on the disk when the call returns, renaming one over another, and
 * the two together.
 * Does not own: the order of the steps (`project-store.ts`), which is what makes a save whole.
 * Runs in: Electron main.
 */
import { open, rename } from 'node:fs/promises';
import { dirname } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

/** What the store does to the disk; a test passes its own to cut it short. */
export interface DiskSteps {
  /** Writes `data` as the whole content of `path` and flushes it to the disk. */
  readonly write: (path: string, data: Uint8Array) => Promise<void>;
  /** Puts `from` in the place of `to`. */
  readonly rename: (from: string, to: string) => Promise<void>;
}

const isWindows = process.platform === 'win32';

/** Codes with which Windows refuses a rename while a virus scanner or a backup has the file open. */
const IN_USE = new Set(['EPERM', 'EACCES', 'EBUSY']);

/** How long the pauses between the tries to rename are, in milliseconds. */
const PAUSES_MS = [10, 30, 100, 300, 1000];

const isInUse = (error: unknown): boolean =>
  error instanceof Error && 'code' in error && IN_USE.has(String(error.code));

/** Flushes the names in a folder. Windows does so itself and opens no folder. */
async function flushFolder(folder: string): Promise<void> {
  if (isWindows) return;
  const handle = await open(folder, 'r');
  try {
    // Some network and USB file systems flush no folder. The rename is done all the same.
    await handle.sync().catch(() => undefined);
  } finally {
    await handle.close();
  }
}

/** The adapter over `node:fs`. */
export const diskSteps: DiskSteps = {
  async write(path, data) {
    const handle = await open(path, 'w', 0o600);
    try {
      await handle.writeFile(data);
      await handle.sync();
    } finally {
      await handle.close();
    }
  },
  async rename(from, to) {
    for (const pauseMs of isWindows ? PAUSES_MS : []) {
      try {
        await rename(from, to);
        return;
      } catch (error) {
        if (!isInUse(error)) throw error;
        await wait(pauseMs);
      }
    }
    await rename(from, to);
    await flushFolder(dirname(to));
  },
};

/** Puts `data` at `path` in one step, so that a file of that name is never half written. */
export async function writeWhole(steps: DiskSteps, path: string, data: Uint8Array): Promise<void> {
  await steps.write(`${path}.tmp`, data);
  await steps.rename(`${path}.tmp`, path);
}
