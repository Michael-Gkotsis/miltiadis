/**
 * Checks the commit messages of the current branch with commitlint (M0 plan 11.6, STD-REPO-01).
 *
 * `pnpm check` runs this as a step; CI runs it through `pnpm check`. The range is the commits that
 * are on HEAD and not on `origin/main`, so the history of `main` is never checked again.
 *
 * Usage: node ci/commitlint-range.mjs
 *
 * Environment:
 *   COMMITLINT_FROM  checks `COMMITLINT_FROM..HEAD` instead of the merge base with `origin/main`.
 *
 * Skipped, with a line that says so, on a push to `main` (`GITHUB_REF=refs/heads/main`): a merge
 * there carries the pull-request title, and the commits were checked on the branch before the merge.
 * A missing `origin/main` is an error, never a skip: in CI the checkout uses `fetch-depth: 0`.
 */
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Runs git and returns trimmed stdout, or null (after saying why on stderr) when git fails. */
function git(args) {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  if (result.status === 0) return result.stdout.trim();
  console.error(
    `commitlint: git ${args.join(' ')} failed: ${result.stderr.trim() || result.error}`,
  );
  return null;
}

if (process.env.GITHUB_REF === 'refs/heads/main') {
  console.log('commitlint: skipped on a push to main (the commits were checked on their branch)');
  process.exit(0);
}

const from = process.env.COMMITLINT_FROM ?? git(['merge-base', 'HEAD', 'origin/main']);
if (from === null || from === '') {
  console.error(
    'commitlint: no merge base with origin/main. Run `git fetch origin main` (in CI the checkout needs fetch-depth: 0).',
  );
  process.exit(1);
}

const count = Number(git(['rev-list', '--count', `${from}..HEAD`]) ?? '0');
if (count === 0) {
  console.log(`commitlint: no commits between ${from.slice(0, 7)} and HEAD; nothing to check`);
  process.exit(0);
}

console.log(`commitlint: ${count} commit(s) from ${from.slice(0, 7)} to HEAD`);
const result = spawnSync('pnpm', ['exec', 'commitlint', '--from', from, '--to', 'HEAD'], {
  cwd: root,
  stdio: 'inherit',
  // pnpm is a .cmd shim on Windows, which only a shell can start.
  shell: process.platform === 'win32',
});
process.exit(result.status ?? 1);
