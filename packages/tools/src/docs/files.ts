/**
 * The files of a repository tree, as the documentation checks see them.
 *
 * @remarks
 * Owns: the `Tree` view of a set of files (the disk, or a map in a self-test); listing the files that git
 * tracks or that are new and not ignored (the command `git ls-files -co --exclude-standard`), so a file counts
 * from the moment it exists and an ignored build output never does; reading a file with LF line ends; the
 * forward-slash paths all checks use.
 * Does not own: deciding which files matter (each check does).
 * Runs in: Node 24 and 26 only.
 *
 * @packageDocumentation
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Directories whose files are never documents: third-party code and build output. */
const SKIPPED = /(?:^|\/)(?:node_modules|vendor|target|dist|out)\//;

/**
 * Every file under `root` that git tracks or would add, sorted, as forward-slash paths relative to `root`.
 *
 * @param root - A directory inside a git work tree (the repository, or a fixture inside it).
 * @throws Error when git cannot list the files.
 */
export function listFiles(root: string): string[] {
  const result = spawnSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(`git ls-files failed in ${root}: ${result.stderr.trim()}`);
  }
  return [...new Set(result.stdout.split('\0').filter((name) => name !== ''))]
    .map((name) => name.replaceAll('\\', '/'))
    .filter((name) => !SKIPPED.test(name) && existsSync(join(root, name)))
    .sort(compareBytes);
}

/** A set of files the checks read: the repository on disk, or a map of paths to text in a self-test. */
export interface Tree {
  /** Every file, sorted, as forward-slash paths. */
  readonly files: readonly string[];
  /** Whether the file exists. */
  has(path: string): boolean;
  /** The text of a file, LF line ends. */
  read(path: string): string;
}

/** The files of a directory on disk, as `listFiles` finds them. */
export function diskTree(root: string): Tree {
  const files = listFiles(root);
  return {
    files,
    has: (path) => existsSync(join(root, path)),
    read: (path) => readText(root, path),
  };
}

/** A tree held in memory (the self-tests of the checks). */
export function mapTree(contents: ReadonlyMap<string, string>): Tree {
  const files = [...contents.keys()].sort(compareBytes);
  return {
    files,
    has: (path) => contents.has(path),
    read: (path) => {
      const text = contents.get(path);
      if (text === undefined) throw new Error(`no such file in the tree: ${path}`);
      return text;
    },
  };
}

/** Byte order of the path, so the index is the same on every system and locale. */
export function compareBytes(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** The text of a file with LF line ends. */
export function readText(root: string, path: string): string {
  return readFileSync(join(root, path), 'utf8').replaceAll('\r\n', '\n');
}
