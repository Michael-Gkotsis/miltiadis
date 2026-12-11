/**
 * `pnpm check` and `pnpm check:changed`: the one list of steps that CI, the Stop hook and
 * an agent run (M0 plan section 7.9).
 *
 * Usage:
 *   pnpm check           every step, in order (the pull-request gate)
 *   pnpm check:changed   the local tier: only steps whose `changed` rule matches the files
 *                        changed against the merge base (it never replaces `pnpm check` before a push)
 *
 * A later task adds its step to `steps` in the same commit as the code it checks; the order
 * of the array is the order of the plan's list. A step is a command plus, optionally, a
 * `changed` rule: `true` runs it in the local tier always, a function runs it when it returns
 * true for the changed file list, and no rule leaves it out of the local tier.
 *
 * The script needs only Node, so it runs before anything else is installed or built.
 */
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * @typedef {object} Step
 * @property {string} name Shown in the output and in the timing table.
 * @property {string[]} command Program and arguments, run from the repository root.
 * @property {true | ((files: readonly string[]) => boolean)} [changed] Local-tier rule; see the file header.
 */

/** @type {readonly Step[]} */
const steps = [
  {
    name: 'tools: pinned Node and pnpm',
    command: ['bash', 'ci/setup.sh', '--check'],
    changed: (files) =>
      files.some((f) => f === '.node-version' || f === 'package.json' || f.startsWith('ci/')),
  },
  {
    name: 'tsc --build (solution)',
    command: ['pnpm', 'exec', 'tsc', '--build'],
    changed: true, // incremental: unchanged projects are skipped
  },
];

/** Runs a command with inherited output; returns its exit status. */
function run(command) {
  const [program, ...args] = command;
  const result = spawnSync(program, args, {
    cwd: root,
    stdio: 'inherit',
    // pnpm is a .cmd shim on Windows, which only a shell can start.
    shell: process.platform === 'win32',
  });
  return result.status ?? 1;
}

/** Runs git and returns its trimmed stdout lines, or null when git fails. */
function git(args) {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  if (result.status !== 0) return null;
  return result.stdout.split('\n').filter((line) => line !== '');
}

/**
 * Files changed against the merge base with `origin/main`, plus uncommitted and untracked
 * files. Returns null when no base exists (a fresh clone with no `origin/main`); the caller
 * then treats everything as changed.
 */
function changedFiles() {
  const base = git(['merge-base', 'HEAD', 'origin/main'])?.[0];
  if (base === undefined) return null;
  const committed = git(['diff', '--name-only', base]) ?? [];
  const untracked = git(['ls-files', '--others', '--exclude-standard']) ?? [];
  return [...new Set([...committed, ...untracked])];
}

const args = process.argv.slice(2);
const unknown = args.filter((arg) => arg !== '--changed');
if (unknown.length > 0) {
  console.error(`check: unknown argument ${unknown.join(' ')}; use --changed or nothing`);
  process.exit(2);
}
const localTier = args.includes('--changed');

let selected = steps;
if (localTier) {
  const files = changedFiles();
  selected = steps.filter((step) => {
    if (step.changed === undefined) return false;
    if (step.changed === true || files === null) return true;
    return step.changed(files);
  });
}

const timings = [];
let failed = null;
for (const step of selected) {
  console.log(`\n=== ${step.name}`);
  const started = performance.now();
  const status = run(step.command);
  timings.push({ name: step.name, seconds: (performance.now() - started) / 1000, ok: status === 0 });
  if (status !== 0) {
    failed = step;
    break;
  }
}

console.log('\n--- timings');
for (const t of timings) {
  console.log(`${t.ok ? 'ok  ' : 'FAIL'} ${t.seconds.toFixed(1).padStart(6)} s  ${t.name}`);
}
const tier = localTier ? 'check:changed' : 'check';
if (failed !== null) {
  console.error(`\n${tier}: FAILED at "${failed.name}"`);
  process.exit(1);
}
console.log(`\n${tier}: ok (${selected.length} of ${steps.length} steps)`);
