/**
 * The build manifest of a package: its facts, each read from its source, and its file text
 * (M0 plan 3.4; `docs/formats/build-manifest.md`).
 *
 * @remarks
 * Owns: reading the git commit, the versions, the lock digests and the kernel build record, and
 * writing the manifest of a flavour.
 * Does not own: the schema (`@miltiadis/domain`), the fuse values (`fuses.ts`), the kernel build
 * (`../kernels/build.ts`) or reading the fuses back from a package (`check-fuses.ts`).
 * Runs in: Node 24 and 26 only. Needs git and a checkout (depth 1 is enough).
 *
 * `commit` ends in `-dirty` when the working tree differs from the commit, untracked files included.
 * `fuses` is the table that packaging writes into the executable; `release:check-fuses` reads the
 * executable back and compares, because a manifest inside the archive is written before the fuses are.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BuildManifest } from '@miltiadis/domain';
import { OUTPUT_DIR as KERNELS_DIR } from '../kernels/build.ts';
import { fuseTable, type Flavour } from './fuses.ts';

/** Everything in a manifest that does not depend on the flavour. */
export type BuildFacts = Omit<BuildManifest, 'kind' | 'schemaVersion' | 'flavour' | 'fuses'>;

const sha256 = (file: string): string =>
  createHash('sha256').update(readFileSync(file)).digest('hex');

const json = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'));

function git(root: string, args: readonly string[]): string {
  const result = spawnSync('git', [...args], { cwd: root, encoding: 'utf8' });
  if (result.status !== 0) {
    throw new Error(
      `package: git ${args.join(' ')} failed (in a container: git config --global --add safe.directory "$GITHUB_WORKSPACE"):\n${result.stderr}`,
    );
  }
  return result.stdout.trim();
}

/** The commit of the checkout, marked when the tree differs from it. */
export function readCommit(root: string): string {
  const head = git(root, ['rev-parse', 'HEAD']);
  return git(root, ['status', '--porcelain']) === '' ? head : `${head}-dirty`;
}

/** When the commit of the checkout was made, in seconds since 1970. */
export const readCommitSeconds = (root: string): number =>
  Number(git(root, ['log', '-1', '--format=%ct']));

/** The kernel build record that `pnpm kernels:build` writes beside the module. */
interface KernelRecord {
  readonly file: string;
  readonly sha256: string;
  readonly bytes: number;
  readonly abiVersion: number;
  readonly layoutHash: number;
  readonly builtOn: 'linux' | 'win32';
  readonly rustc: string;
}

/** The built kernel module and its record; throws when the two do not agree. */
export function readKernels(root: string): { path: string; record: KernelRecord } {
  const dir = join(root, KERNELS_DIR);
  // SAFETY: written by kernels:build just before; the manifest's schema checks every field it takes.
  const record = json(join(dir, 'kernels.json')) as KernelRecord;
  const path = join(dir, record.file);
  if (sha256(path) !== record.sha256) {
    throw new Error(`package: ${path} is not the module of kernels.json; run pnpm kernels:build`);
  }
  return { path, record };
}

/** The version that the package installed in `folder` declares. */
export const packageVersion = (folder: string): string =>
  (json(join(folder, 'package.json')) as { version: string }).version;

/** Reads the facts of a build from the repository at `root`. */
export function readBuildFacts(root: string): BuildFacts {
  const app = join(root, 'packages', 'app');
  const { record } = readKernels(root);
  return {
    appVersion: packageVersion(app),
    commit: readCommit(root),
    electron: packageVersion(join(app, 'node_modules', 'electron')),
    node: process.versions.node,
    // The compiler that type-checks the sources (`tsc`); TypeScript 6 only serves the lint tools.
    typescript: packageVersion(join(root, 'node_modules', 'typescript-7')),
    rustc: record.rustc,
    lockHashes: {
      pnpmLock: sha256(join(root, 'pnpm-lock.yaml')),
      cargoLock: sha256(join(root, 'Cargo.lock')),
    },
    kernels: {
      sha256: record.sha256,
      bytes: record.bytes,
      abiVersion: record.abiVersion,
      layoutHash: record.layoutHash,
      builtOn: record.builtOn,
    },
  };
}

/** A value with the keys of every object in sorted order. */
function sorted(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([key, item]) => [key, sorted(item)]),
  );
}

/** The text of `build-manifest.json` for a flavour: checked against the schema, keys sorted, LF. */
export function manifestText(facts: BuildFacts, flavour: Flavour): string {
  const manifest = BuildManifest.parse({
    kind: 'build-manifest',
    schemaVersion: 1,
    flavour,
    fuses: fuseTable(flavour),
    ...facts,
  });
  return `${JSON.stringify(sorted(manifest), null, 2)}\n`;
}
