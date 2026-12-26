/**
 * Looks for paths of this machine in a built module.
 *
 * @remarks
 * Owns: `machinePathsIn`.
 * Does not own: the builds that call it (`build.ts`, `../decoders/build.ts`).
 * Runs in: Node 24 and 26 only.
 */
import { homedir } from 'node:os';

/** Paths of this machine that must not appear in the module (WASM-40 item 7). */
function machinePaths(root: string): string[] {
  const forms = [root, root.replaceAll('\\', '/'), homedir(), homedir().replaceAll('\\', '/')];
  return [...new Set(forms)].filter((p) => p.length > 3);
}

/** Whether `needle` occurs in `haystack`. */
function containsBytes(haystack: Uint8Array, needle: Uint8Array): boolean {
  outer: for (let i = 0; i + needle.length <= haystack.length; i++) {
    for (let j = 0; j < needle.length; j++) if (haystack[i + j] !== needle[j]) continue outer;
    return true;
  }
  return false;
}

/** The paths of this machine that the module `bytes` holds: the repository, the home folder. */
export const machinePathsIn = (bytes: Uint8Array, root: string): string[] =>
  machinePaths(root).filter((path) => containsBytes(bytes, new TextEncoder().encode(path)));
