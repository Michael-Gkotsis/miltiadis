/**
 * What a planner added to a pack lies beside it in numbered folders: finding them, making a place for the
 * next one and removing one (M2 plan 3.3; M15-T04).
 *
 * @remarks
 * Owns: `createShelf`: the names of the folders, the next number, the choice between the pack folder and that
 * of the application, and the test for links before anything is written or removed.
 * Does not own: what lies in a folder: better heights (`patches.ts`) and map sheets (`../sheets/sheets.ts`).
 * Runs in: Electron main and the database thread.
 *
 * A folder is `<shelf>/<letter><number>/` below the pack folder or, for a pack on a disk that cannot be
 * written, below a folder of the application that has the pack's id. Its number says when it was added.
 *
 * SECURITY: the pack folder comes from another person's machine and may hold links. Nothing is written or
 * removed through one.
 */
import { lstat, mkdir, readdir, realpath, rename, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { PackManifest } from '@miltiadis/domain';
import { isAbsent } from './pack-file.ts';

/** What one is called while it is built. */
const BUILDING = '.building';

/** What a shelf holds. */
export interface ShelfKind {
  /** Its folder below the pack folder. */
  readonly folder: string;
  /** The letter before a number. */
  readonly letter: string;
  /** The file without which a folder on it is nothing. */
  readonly record: string;
  /** The most that a pack is opened with; each may hold a file open. */
  readonly most: number;
}

/** A place for something that is about to be built. */
export interface ShelfPlace {
  readonly id: string;
  /** An empty folder on the disk where it will lie. */
  readonly temporary: string;
  /** Gives what is finished in `folder` its name. */
  readonly keep: (folder: string) => Promise<void>;
}

/** The folders of one kind beside a pack. */
export interface Shelf {
  /** Each id with the real path of the pack folder that it lies below, in the order in which they were added. */
  readonly list: (roots: readonly string[]) => Promise<[id: string, root: string][]>;
  /**
   * Makes a place for the next one: in the pack folder, or in that of the application when the pack folder
   * cannot be written. Null when the pack has as many as it can be opened with. One is built at a time, so
   * what a crash left behind is removed here. For one that takes the place of `replaces` it is on the same
   * disk as that one.
   */
  readonly place: (
    roots: readonly [string, string],
    replaces?: string | null,
  ) => Promise<ShelfPlace | null>;
  /**
   * Puts what is finished in `built`, a folder in the temporary one of a place, where `id` lies. No file of
   * `id` may be open. When that fails the old one is still there.
   */
  readonly replace: (roots: readonly string[], id: string, built: string) => Promise<void>;
  /** Removes `id` wherever it lies. No file of it may be open: Windows refuses that. */
  readonly remove: (roots: readonly string[], id: string) => Promise<void>;
}

/** The folders that may hold what was added to a pack: its own, and that of the application. */
export function shelfRoots(
  packFolder: string,
  { id }: Pick<PackManifest, 'id'>,
  appFolder: string,
): readonly [string, string] {
  // The schema of the manifest holds an id to lower-case letters, digits and hyphens.
  return [packFolder, join(appFolder, id)];
}

/**
 * Whether what `parts` name below `root` is not there or lies there itself, and is no link to elsewhere.
 * SECURITY: asked before anything is written or removed, because a pack folder may hold links.
 */
export async function isOwn(root: string, ...parts: readonly string[]): Promise<boolean> {
  try {
    return (await realpath(join(root, ...parts))) === join(await realpath(root), ...parts);
  } catch (error) {
    if (!isAbsent(error)) throw error;
    // A link whose target is gone is absent to `realpath`, and present to `lstat`.
    return lstat(join(root, ...parts)).then(
      () => false,
      () => true,
    );
  }
}

/** Makes the functions for one kind. */
export function createShelf({ folder, letter, record, most }: ShelfKind): Shelf {
  const isId = (name: string): boolean => name.startsWith(letter) && /^.\d{4}$/.test(name);

  const idsIn = async (root: string): Promise<string[]> => {
    try {
      return (await readdir(join(root, folder))).filter(isId);
    } catch (error) {
      if (isAbsent(error)) return [];
      throw error;
    }
  };

  const shelf: Shelf = {
    async list(roots) {
      const places = new Map<string, string>();
      for (const root of roots) {
        const ids = await idsIn(root);
        if (ids.length === 0) continue;
        const real = await realpath(root);
        for (const id of ids) if (!places.has(id)) places.set(id, real);
      }
      return [...places].sort(([a], [b]) => a.localeCompare(b, 'en'));
    },

    async place(roots, replaces = null) {
      const taken = [...(await idsIn(roots[0])), ...(await idsIn(roots[1]))];
      const last = Math.max(0, ...taken.map((id) => Number(id.slice(1))));
      // Beside the one it replaces: a folder is not renamed onto another disk.
      const there = (await shelf.list(roots)).find(([name]) => name === replaces)?.[1];
      if (there === undefined && (taken.length >= most || last >= 9999)) return null;
      const id = `${letter}${String(last + 1).padStart(4, '0')}`;
      const make = async (root: string): Promise<ShelfPlace> => {
        const temporary = join(root, folder, BUILDING);
        await rm(temporary, { recursive: true, force: true });
        await mkdir(temporary, { recursive: true });
        return { id, temporary, keep: (built) => rename(built, join(root, folder, id)) };
      };
      try {
        if (there !== undefined && (await isOwn(there, folder))) return await make(there);
        if (await isOwn(roots[0], folder)) return await make(roots[0]);
        return await make(roots[1]);
      } catch (error) {
        const code = error instanceof Error && 'code' in error ? String(error.code) : '';
        if (!['EACCES', 'EPERM', 'EROFS'].includes(code)) throw error;
        return make(roots[1]);
      }
    },

    async replace(roots, id, built) {
      const root = (await shelf.list(roots)).find(([name]) => name === id)?.[1];
      if (root === undefined || !(await isOwn(root, folder, id)))
        throw new Error('shelf.not-there');
      const [path, aside] = [join(root, folder, id), join(dirname(built), 'replaced')];
      await rename(path, aside);
      try {
        await rename(built, path);
      } catch (error) {
        await rename(aside, path);
        throw error;
      }
    },

    async remove(roots, id) {
      if (!isId(id)) return;
      for (const root of roots) {
        if (!(await isOwn(root, folder))) continue;
        const path = join(root, folder, id);
        // Of a link the link alone goes.
        if (!(await isOwn(root, folder, id))) {
          await rm(path, { force: true });
          continue;
        }
        // Without its record a folder is nothing, so one that is half removed is gone too.
        await rm(join(path, record), { force: true });
        await rm(path, { recursive: true, force: true, maxRetries: 5 });
      }
    },
  };
  return shelf;
}
