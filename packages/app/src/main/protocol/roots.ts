/**
 * The root registry: which reserved first path segments reach which folder (M0 plan 2.6, 4.5 step 3).
 *
 * @remarks
 * Owns: the mount table of the folder roots (`~probe`), one segment each, and the real path of each,
 * resolved once at mount time. The name `~pack` is reserved: its roots have a second segment, the
 * mount id, and serve open handles (`pack-range.ts`, `../packs/mounts.ts`).
 * Does not own: the bundle root (a plain folder or the ASAR archive, passed to the handler) or how a
 * request is checked against a root (`handler.ts`).
 * Runs in: Electron main.
 *
 * SECURITY: the handler never sees a path that did not come from this registry.
 */
import { realpathSync } from 'node:fs';
import { PACK_ROOT } from './pack-range.ts';

/** One mounted folder. */
export interface MountedRoot {
  /** The reserved first segment, such as `~probe`. */
  readonly name: string;
  /** The folder with its symbolic links resolved. */
  readonly realDir: string;
}

/** The registry of mounted roots. */
export interface RootRegistry {
  /**
   * Mounts `dir` under `name`; throws when the name is not `~` plus lower-case letters, digits and
   * `-`, is `~pack` or is taken.
   */
  mount(name: string, dir: string): void;
  /** Removes a mount; a name that is not mounted is ignored. */
  unmount(name: string): void;
  /** The root mounted under `name`, or `undefined`. */
  get(name: string): MountedRoot | undefined;
}

const MOUNT_NAME = /^~[a-z][a-z0-9-]*$/;

/** A new, empty registry. */
export function createRootRegistry(): RootRegistry {
  const roots = new Map<string, MountedRoot>();
  return {
    mount(name, dir) {
      if (!MOUNT_NAME.test(name)) throw new Error(`protocol.mount.bad-name: ${name}`);
      if (name === PACK_ROOT) throw new Error(`protocol.mount.reserved: ${name}`);
      if (roots.has(name)) throw new Error(`protocol.mount.taken: ${name}`);
      // `.native` is the same libuv call as `fs.promises.realpath` in files.ts. The JavaScript
      // `realpathSync` keeps Windows 8.3 short names (RUNNER~1) that the native one expands, and
      // the two answers would then never lie inside each other.
      roots.set(name, { name, realDir: realpathSync.native(dir) });
    },
    unmount(name) {
      roots.delete(name);
    },
    get(name) {
      return roots.get(name);
    },
  };
}
