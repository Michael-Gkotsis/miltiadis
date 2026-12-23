/**
 * `pnpm tools fixtures:check`: every committed test fixture is listed with its hash (shared decisions
 * 6.4; M0 plan 10).
 *
 * @remarks
 * Owns: which tracked files are fixtures, and comparing them with `tests/fixtures.lock.json`.
 * Does not own: the fixtures, or fetching large ones (`pnpm fixtures:fetch`, M1).
 * Runs in: Node 24 and 26 only.
 *
 * A fixture is a data file in a folder named `fixtures` or `vectors`. Code there is not one, nor are
 * the cases that a check of `packages/tools` or the end-to-end suite holds as hand-written source: a
 * reviewer reads those, and nobody reads the bytes of a database.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const LOCK = 'tests/fixtures.lock.json';
/** Small fixtures only: a larger file is fetched by hash and never committed. */
const MAX_BYTES = 1_000_000;
const IN_FIXTURES = /(?:^|\/)(?:fixtures|vectors)\//;
const CODE = /\.(?:ts|tsx|js|mjs|cjs)$/;
const HAND_WRITTEN = ['packages/tools/', 'packages/app/e2e/'];

/** One entry of the lock file. */
export interface LockedFixture {
  readonly path: string;
  readonly bytes: number;
  readonly sha256: string;
  /** Where the source bytes come from; `null` for a file made in this repository. */
  readonly url: string | null;
  readonly licence: string;
  /** The first tier of `test-strategy.md` section 5 that uses it. */
  readonly tier: 'local' | 'nightly' | 'milestone';
}

/** The fixtures among the tracked files. */
export const fixturesOf = (files: readonly string[]): string[] =>
  files.filter(
    (file) =>
      IN_FIXTURES.test(file) &&
      !CODE.test(file) &&
      !HAND_WRITTEN.some((folder) => file.startsWith(folder)),
  );

/** Every difference between the lock and the fixtures there are; `read` gives a file's bytes or `null`. */
export function compareFixtures(
  locked: readonly LockedFixture[],
  found: readonly string[],
  read: (path: string) => Uint8Array | null,
): string[] {
  const listed = new Set(locked.map(({ path }) => path));
  const unlisted = found.filter((path) => !listed.has(path));
  return [
    ...(listed.size === locked.length ? [] : ['a path is listed twice']),
    ...unlisted.map((path) => `${path}: not listed`),
    ...locked.flatMap(({ path, bytes, sha256 }) => {
      const content = read(path);
      if (content === null) return [`${path}: listed, but not there`];
      if (content.length > MAX_BYTES) return [`${path}: over 1 MB; large fixtures are fetched`];
      const isSame =
        content.length === bytes && createHash('sha256').update(content).digest('hex') === sha256;
      return isSame ? [] : [`${path}: not the listed bytes`];
    }),
  ];
}

/**
 * Runs the check on the repository.
 *
 * @returns Lines to print and the exit status.
 */
export function runFixturesCheck(root: string): {
  readonly output: readonly string[];
  readonly status: number;
} {
  // New files count before they are committed, so the check fails before the commit and not after.
  const args = ['ls-files', '--cached', '--others', '--exclude-standard', '-z'];
  const git = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });
  if (git.status !== 0) throw new Error(`fixtures:check: git gave no list: ${git.stderr}`);
  // SAFETY: a committed file of this repository, in the shape above.
  const { fixtures } = JSON.parse(readFileSync(join(root, LOCK), 'utf8')) as {
    fixtures: readonly LockedFixture[];
  };
  const problems = compareFixtures(fixtures, fixturesOf(git.stdout.split('\0')), (path) =>
    existsSync(join(root, path)) ? readFileSync(join(root, path)) : null,
  );
  return problems.length === 0
    ? { output: [`fixtures:check: ok (${String(fixtures.length)} fixtures)`], status: 0 }
    : { output: problems.map((line) => `fixtures:check: FAILED: ${line}`), status: 1 };
}
