/**
 * Forward-slash path helpers for the documentation checks.
 *
 * @remarks
 * Owns: `basename` and `relative` on `/`-separated repository paths, the same on Windows and Linux.
 * Does not own: file system access or paths of the host (use `node:path` for those).
 * Runs in: Node 24 and 26 only.
 *
 * @packageDocumentation
 */

/** Path helpers over repository paths (always `/`). */
export const posix = {
  /** The last segment of a path. */
  basename(path: string): string {
    return path.slice(path.lastIndexOf('/') + 1);
  },

  /** The path of `to` as seen from the folder `from` (both relative to the same root). */
  relative(from: string, to: string): string {
    const a = from.split('/').filter((s) => s !== '');
    const b = to.split('/');
    let common = 0;
    while (common < a.length && common < b.length - 1 && a[common] === b[common]) common++;
    return [...a.slice(common).map(() => '..'), ...b.slice(common)].join('/');
  },
};
