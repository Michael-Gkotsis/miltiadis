/**
 * The mount table of the open terrain packs: a mount id to the pack folder and its open archives.
 *
 * @remarks
 * Owns: every archive handle that a pack mount holds, from `add` until it is closed: on a close, on
 * a new mount of the same pack, when a newer pack takes its place and at quit.
 * Does not own: checking a pack and opening its files (`open-pack.ts`) or answering a request
 * (`../protocol/pack-range.ts`).
 * Runs in: Electron main.
 *
 * A mount id is the first 16 hexadecimal digits of the content hash that the manifest claims, and
 * opening does not check that claim against the archives. So while an id is mounted it is bound to
 * its folder: the same folder may be mounted again, which takes fresh handles, and another folder
 * with the same id is refused until the first is closed. A second pack can then never take the place
 * of the one on the screen under its address. One that is only drawn beside it (M16) has no such right: a
 * copy of it that a person opens takes its place.
 *
 * INVARIANT: at most `MAX_MOUNTS` packs are mounted: the open one, the one being switched to and those drawn
 * beside it, so a window that forgets to close cannot gather handles. Those beside make way first.
 */
import type { FileHandle } from 'node:fs/promises';
import type { PackArchives } from '../protocol/pack-range.ts';

/** How many packs can be mounted at once; the window opens at most 12 beside the open one, and an overview. */
export const MAX_MOUNTS = 16;
/** Of them, those that are not beside: the open pack and the one being switched to. */
const MAX_OPEN = 2;

/** One mounted pack. */
export interface PackMount {
  readonly mountId: string;
  /** The pack folder with its symbolic links resolved. SECURITY: never sent or logged. */
  readonly realDir: string;
  /** The archives the manifest lists, by file name. */
  readonly archives: ReadonlyMap<string, { readonly handle: FileHandle; readonly bytes: number }>;
  /** It is only drawn beside the open pack. */
  readonly isBeside?: boolean;
}

/** The mount table. */
export interface PackMounts extends PackArchives {
  /**
   * Takes over the handles of `mount`. Answers false, with the handles closed, when another folder
   * holds the id or the table was closed for good.
   */
  add(mount: PackMount): Promise<boolean>;
  /** The folder of a mounted pack. SECURITY: for main alone. */
  folderOf(mountId: string): string | undefined;
  /**
   * Puts the files below `folder`, such as `patches`, in place of those that the mount has there, whose
   * handles are closed; the other files stay open. Answers false, with the new handles closed, when `realDir`
   * is not mounted.
   */
  renew(folder: string, mount: PackMount): Promise<boolean>;
  /** Closes a mount and its handles; an id that is not mounted is ignored. */
  close(mountId: string): Promise<void>;
  /** The same for a mount that is only drawn beside; that of a pack that was opened to work in stays. */
  closeBeside(mountId: string): Promise<void>;
  /** Closes the mounts of the pack folder `realDir`, so that no handle holds its files. */
  closeFolder(realDir: string): Promise<void>;
  /** Closes every mount and refuses later ones: the application is quitting. */
  closeAll(): Promise<void>;
}

/** Closes the handles of a set of archives; one that fails to close does not keep the others open. */
export async function closeArchives(archives: PackMount['archives']): Promise<void> {
  await Promise.allSettled([...archives.values()].map(({ handle }) => handle.close()));
}

/** A new, empty table. */
export function createPackMounts(): PackMounts {
  // In the order of mounting, so the first is the oldest.
  const table = new Map<string, PackMount>();
  let closed = false;

  /** Removes a mount at once and closes its handles; reads under way finish first. */
  const close = async (mountId: string): Promise<void> => {
    const mount = table.get(mountId);
    if (mount === undefined) return;
    table.delete(mountId);
    await closeArchives(mount.archives);
  };

  return {
    find: (mountId) => table.get(mountId)?.archives,
    folderOf: (mountId) => table.get(mountId)?.realDir,
    async renew(folder, { mountId, realDir, archives }) {
      const held = table.get(mountId);
      if (held?.realDir !== realDir) {
        await closeArchives(archives);
        return false;
      }
      const isReplaced = ([path]: readonly [string, unknown]): boolean =>
        path.startsWith(`${folder}/`);
      const files = [...held.archives];
      const kept = files.filter((file) => !isReplaced(file));
      // Before anything is awaited, so that no request finds a closed file.
      table.set(mountId, { ...held, archives: new Map([...kept, ...archives]) });
      await closeArchives(new Map(files.filter(isReplaced)));
      return true;
    },
    async add(mount) {
      const held = table.get(mount.mountId);
      const isTaken =
        held !== undefined &&
        held.realDir !== mount.realDir &&
        (held.isBeside !== true || mount.isBeside === true);
      if (closed || isTaken) {
        await closeArchives(mount.archives);
        return false;
      }
      // The table is changed before anything is awaited, so two opens cannot interleave here.
      const replaced = close(mount.mountId);
      table.set(mount.mountId, mount);
      const idsOf = (isBeside: boolean): string[] =>
        [...table.values()]
          .filter((each) => (each.isBeside ?? false) === isBeside)
          .map(({ mountId }) => mountId);
      const [open, beside] = [idsOf(false), idsOf(true)];
      const oldest = [
        ...open.slice(0, Math.max(0, open.length - MAX_OPEN)),
        ...beside.slice(0, Math.max(0, beside.length + MAX_OPEN - MAX_MOUNTS)),
      ];
      await Promise.all([replaced, ...oldest.map(close)]);
      return true;
    },
    close,
    async closeBeside(mountId) {
      if (table.get(mountId)?.isBeside === true) await close(mountId);
    },
    async closeFolder(realDir) {
      const held = [...table.values()].filter((mount) => mount.realDir === realDir);
      await Promise.all(held.map(({ mountId }) => close(mountId)));
    },
    async closeAll() {
      closed = true;
      await Promise.all([...table.keys()].map(close));
    },
  };
}
