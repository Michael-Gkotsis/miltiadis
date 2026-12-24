/**
 * The containment test of two paths that have their symbolic links resolved.
 *
 * @remarks
 * Owns: `isInside`.
 * Does not own: resolving the links (the caller does it first).
 * Runs in: Electron main.
 *
 * SECURITY: the one rule by which a mounted root and a pack folder are not left. A name that only
 * begins with two dots is refused too.
 */
import { isAbsolute, relative } from 'node:path';

/** True when `candidate` is `root` or lies below it. */
export function isInside(root: string, candidate: string): boolean {
  if (candidate === root) return true;
  const path = relative(root, candidate);
  return path !== '' && !path.startsWith('..') && !isAbsolute(path);
}
