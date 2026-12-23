/**
 * `pnpm check` and `pnpm check:changed`: the one list of steps that CI, the Stop hook and
 * an agent run (M0 plan section 7.9).
 *
 * Usage:
 *   pnpm check                  every step, in order (the pull-request gate)
 *   pnpm check --group static   only the steps of one CI job group (`static`, `unit` and `gates`), so
 *                               CI can split the same list into parallel jobs
 *   pnpm check:changed          the local tier: only steps whose `changed` rule matches the files
 *                               changed against the merge base (it never replaces `pnpm check` before a push)
 *
 * A later task adds its step to `steps` in the same commit as the code it checks; the order
 * of the array is the order of the plan's list. A step is a command plus, optionally, a
 * `changed` rule: `true` runs it in the local tier always, a function runs it when it returns
 * true for the changed file list, and no rule leaves it out of the local tier. A step may also give
 * `localCommand`, the command of the local tier (the same tool on the changed files only), and
 * `platforms`, the systems it runs on when not all of them.
 *
 * The script needs only Node, so it runs before anything else is installed or built.
 */
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * @typedef {object} Step
 * @property {string} name Shown in the output and in the timing table.
 * @property {string} group The CI job group that runs the step (`--group`); every step has one.
 * @property {string[]} command Program and arguments, run from the repository root.
 * @property {true | ((files: readonly string[]) => boolean)} [changed] Local-tier rule; see the file header.
 * @property {(files: readonly string[]) => string[]} [localCommand] The command of the local tier when it
 *   differs from `command` (for example the same tool on the changed files only).
 * @property {readonly NodeJS.Platform[]} [platforms] The systems the step runs on (`process.platform`
 *   values); every system when absent. A skipped step is named in the output.
 */

/** @type {readonly Step[]} */
const steps = [
  {
    name: 'tools: pinned Node, pnpm and Rust',
    group: 'static',
    command: ['bash', 'ci/setup.sh', '--check'],
    changed: (files) =>
      files.some(
        (f) =>
          f === '.node-version' ||
          f === 'package.json' ||
          f === 'rust-toolchain.toml' ||
          f.startsWith('ci/'),
      ),
  },
  {
    name: 'format check (Prettier)',
    group: 'static',
    command: ['pnpm', 'exec', 'prettier', '--check', '.'],
    changed: true, // M0 plan 7.9 narrows the local tier to changed files once the tree is large
  },
  {
    name: 'tsc --build (solution)',
    group: 'static',
    command: ['pnpm', 'exec', 'tsc', '--build'],
    changed: true, // incremental: unchanged projects are skipped
  },
  // Export lists of the engine packages (M00-T29; spike S-16 fallback, STD-CMT-18): etc/<package>.api.md
  // must be what `pnpm tools api-report` writes from the declarations the step before emitted.
  {
    name: 'API reports (export lists of the engine packages are current)',
    group: 'static',
    command: ['pnpm', 'tools', 'api-report', '--check'],
    changed: (files) =>
      files.some(
        (f) =>
          /^packages\/(?:domain|terrain|sim|symbology)\//.test(f) ||
          f === 'packages/tools/src/docs/api-report.ts' ||
          f === 'tsconfig.base.json' ||
          f === 'pnpm-lock.yaml',
      ),
  },
  {
    name: 'compiler pair (TypeScript 7 and the TypeScript 6 alias agree on the probe)',
    group: 'static',
    command: ['pnpm', 'tools', 'compiler-pair'],
    changed: (files) =>
      files.some(
        (f) =>
          f === 'pnpm-workspace.yaml' ||
          f === 'tsconfig.base.json' ||
          f.startsWith('packages/tools/src/ci/compiler-pair') ||
          f.startsWith('packages/tools/src/ci/fixtures/compiler-pair/'),
      ),
  },
  {
    name: 'lint (ESLint, typescript-eslint on the TypeScript 6 alias, no warnings)',
    group: 'static',
    command: ['pnpm', 'exec', 'eslint', '--max-warnings', '0', '.'],
    // Local tier (M0 plan 7.9): the changed files only. A change to the configuration, the
    // dependencies or a compiler setting can alter any file's result, so then everything is linted.
    changed: (files) => files.some((f) => lintable(f) || affectsAllLint(f)),
    localCommand: (files) => {
      const base = ['pnpm', 'exec', 'eslint', '--max-warnings', '0'];
      if (files.some(affectsAllLint)) return [...base, '.'];
      return [
        ...base,
        '--no-error-on-unmatched-pattern',
        ...files.filter((f) => lintable(f) && existsSync(resolve(root, f))),
      ];
    },
  },
  // Feature-Sliced Design of the renderer (M00-T16; M0 plan 7.9, 9.1; STD-FSD-11), after ESLint.
  // It needs the whole tree, so the local tier runs it whole when the renderer or its rules changed.
  {
    name: 'Steiger (Feature-Sliced Design of the renderer)',
    group: 'static',
    command: ['pnpm', 'exec', 'steiger', 'packages/app/src/renderer', '--fail-on-warnings'],
    changed: (files) =>
      files.some(
        (f) =>
          f.startsWith('packages/app/src/renderer/') ||
          f === 'steiger.config.js' ||
          f === 'pnpm-lock.yaml',
      ),
  },
  {
    name: 'lint fixtures (every local rule fails on its fixture as intended)',
    group: 'static',
    command: ['pnpm', 'tools', 'lint-fixtures'],
    changed: (files) =>
      files.some(
        (f) =>
          f === 'eslint.config.js' ||
          f === 'steiger.config.js' ||
          f.startsWith('packages/tools/eslint-plugin-local/') ||
          f.startsWith('packages/tools/src/lint/'),
      ),
  },
  {
    name: 'documentation (README, AGENTS.md and CLAUDE.md files, decision links, dead links, index, Rust comment tags)',
    group: 'static',
    command: ['pnpm', 'tools', 'docs:check'],
    changed: (files) =>
      files.some(
        (f) =>
          f.endsWith('.md') ||
          f.endsWith('.rs') ||
          f.startsWith('packages/tools/src/docs/') ||
          f.startsWith('packages/tools/eslint-plugin-local/') ||
          /^packages\/[^/]+\/package\.json$/.test(f),
      ),
  },
  // Design tokens (M00-T31; M0 plan 7.9, section 8): tokens.css and tokens.ts must be what
  // `pnpm tools tokens` writes from docs/design/tokens/tokens.json. The local tier runs it when the
  // source, the generator or one of the two generated files changed.
  {
    name: 'design tokens (generated tokens.css and tokens.ts are current)',
    group: 'static',
    command: ['pnpm', 'tools', 'tokens', '--check'],
    changed: (files) =>
      files.some(
        (f) =>
          f === 'docs/design/tokens/tokens.json' ||
          f.startsWith('packages/tools/src/tokens/') ||
          f === 'packages/app/src/renderer/app/styles/tokens.css' ||
          f === 'packages/app/src/renderer/shared/ui/tokens.ts',
      ),
  },
  // Rust (M00-T10; M0 plan 7.9, 11.4). Every cargo command runs with --locked --offline against
  // vendor/cargo; rust-toolchain.toml selects the pinned compiler. The local tier runs them only when a
  // Rust input changed.
  {
    name: 'Rust format (cargo fmt --check)',
    group: 'static',
    command: ['cargo', 'fmt', '--all', '--check'],
    changed: (files) => files.some(rustInput),
  },
  {
    name: 'Clippy, native, every target (no warnings)',
    group: 'static',
    command: [
      'cargo',
      'clippy',
      '--workspace',
      '--all-targets',
      '--locked',
      '--offline',
      '--',
      '-D',
      'warnings',
    ],
    changed: (files) => files.some(rustInput),
  },
  {
    name: 'Clippy, kernels-wasm on wasm32-unknown-unknown (no warnings)',
    group: 'static',
    command: [
      'cargo',
      'clippy',
      '--package',
      'kernels-wasm',
      '--target',
      'wasm32-unknown-unknown',
      '--locked',
      '--offline',
      '--',
      '-D',
      'warnings',
    ],
    changed: (files) => files.some(rustInput),
  },
  // cargo-deny 0.22.3 with deny.toml (M0 plan 11.4): banned crates, licences, sources, offline. The
  // advisories need the RustSec database: the weekly workflow reads it from the network (plan 11.6), and
  // S-18 (T26) adds a vendored copy. Linux only: ci/cargo-tools.sh says why; the check reads the graph of
  // every target, so one system answers for both.
  {
    name: 'cargo deny: bans, licences, sources (offline)',
    group: 'static',
    platforms: ['linux'],
    command: [
      'bash',
      'ci/cargo-tools.sh',
      'run',
      'deny',
      '--frozen',
      'check',
      'bans',
      'licenses',
      'sources',
    ],
    changed: (files) =>
      files.some(
        (f) =>
          rustInput(f) ||
          f === 'deny.toml' ||
          f === 'ci/cargo-tools.sh' ||
          f.startsWith('ci/tools/'),
      ),
  },
  // The kernel module (M00-T11; M0 plan 7.9, 11.6): cargo build for wasm32, the module checks against
  // crates/kernels-wasm/abi.json, the generated abi.generated.ts (`--check`: it must be current) and the
  // copy into packages/terrain/dist/kernels. In the `unit` group because the Vitest tests read the built
  // module, and CI's unit job runs it before them; the static Windows job runs both groups.
  {
    name: 'kernel module (pnpm kernels:build: wasm32 build, module checks, generated ABI)',
    group: 'unit',
    command: ['pnpm', 'kernels:build', '--check'],
    changed: (files) =>
      files.some(
        (f) =>
          rustInput(f) ||
          f.startsWith('packages/tools/src/kernels/') ||
          f === 'packages/terrain/src/kernels/abi.generated.ts',
      ),
    // Locally the generated file is written, not compared: commit it with the change.
    localCommand: () => ['pnpm', 'kernels:build'],
  },
  {
    name: 'cargo test (native, workspace)',
    group: 'static',
    command: ['cargo', 'test', '--workspace', '--locked', '--offline'],
    changed: (files) => files.some(rustInput),
  },
  // Vitest (M00-T07; M0 plan 7.9, 11.6): unit, property and type tests of every package project in
  // vitest.config.ts, with strict guard tags. Its own CI group, so the Linux `unit` job runs it beside
  // `static`. The local tier runs `vitest run --changed <merge base>`: the tests of the changed files and
  // of the files that import them (a change to the configuration reruns everything).
  {
    name: 'Vitest (unit, property and type tests; strict guard tags)',
    group: 'unit',
    // The JSON report is what the test budget reads, in the next step.
    command: [
      'pnpm',
      'exec',
      'vitest',
      'run',
      '--reporter=default',
      '--reporter=json',
      '--outputFile.json=test-results/vitest.json',
      '--coverage', // with the 80 % floor of the engine packages (vitest.config.ts)
    ],
    changed: (files) => files.some(vitestInput),
    localCommand: () => {
      const base = mergeBase();
      return base === undefined
        ? ['pnpm', 'exec', 'vitest', 'run']
        : ['pnpm', 'exec', 'vitest', 'run', '--changed', base];
    },
  },
  // Test budget (M00-T25; test-strategy.md Rule 4): counts and total seconds per layer against
  // tests/budget.json, from the report of the step before. Not in the local tier, which runs only part
  // of the suite.
  {
    name: 'test budget (counts and seconds per layer)',
    group: 'unit',
    command: ['pnpm', 'tools', 'test-budget'],
  },
  // The changed lines of the hot paths that no test runs (test-strategy.md change C3), from the coverage of
  // the Vitest step. Not in the local tier, for the same reason.
  {
    name: 'coverage (changed lines of the hot paths)',
    group: 'unit',
    command: ['pnpm', 'tools', 'coverage'],
  },
  // Spike S-08 on Node worker threads (M00-T12; M0 plan 10.4, risk R-03): 3 threads x 10,000 stack
  // probes at depth 24 on private stacks, and the shared-stack control run; about 3 s. In the `unit`
  // group, after the kernel build, so both systems run it; it prints the spike-report record. It is the
  // Node half of platform canary S-08 and stays in every check: a kernel change can break private
  // stacks (test-strategy C7, ADR-0041).
  {
    name: 'spike S-08 (private Wasm stacks on Node worker threads)',
    group: 'unit',
    command: ['pnpm', 'tools', 'spike', 'S-08'],
    changed: (files) =>
      files.some(
        (f) =>
          rustInput(f) ||
          f.startsWith('packages/terrain/src/kernels/') ||
          f.startsWith('packages/tools/src/kernels/kernel-thread') ||
          f.startsWith('packages/tools/src/spikes/'),
      ),
  },
  {
    name: 'commit messages (commitlint)',
    group: 'static',
    command: ['node', 'ci/commitlint-range.mjs'],
    // Not in the local tier: it needs the branch's commits, which exist only once committed.
  },
  {
    name: 'workflow lint (public-repository rules)',
    group: 'static',
    command: ['pnpm', 'tools', 'workflow-lint'],
    changed: (files) =>
      files.some(
        (f) =>
          f.startsWith('.github/') ||
          f === 'ci/images.json' ||
          f.startsWith('packages/tools/src/ci/'),
      ),
  },
  {
    name: 'supply chain (offline: lockfile, incident list, pnpm settings)',
    group: 'static',
    command: ['pnpm', 'tools', 'supply-chain'],
    changed: (files) =>
      files.some(
        (f) =>
          f === 'pnpm-lock.yaml' ||
          f === 'pnpm-workspace.yaml' ||
          f === 'ci/supply-chain.json' ||
          f.startsWith('.github/') ||
          f.startsWith('packages/tools/src/ci/supply-chain'),
      ),
  },
  // The static half of the offline test (M00-T26; M0 plan 10.6): no updater or network client in what
  // ships, no publish target, no crash reporter, no spell checker, no socket of Node.
  {
    name: 'offline rules (shipped source, dependency tree, packaging settings)',
    group: 'static',
    command: ['pnpm', 'tools', 'offline', '--static'],
    changed: (files) =>
      files.some(
        (f) =>
          /^packages\/(?:app|domain|terrain|sim|symbology)\/src\//.test(f) ||
          f === 'packages/app/electron-builder.json' ||
          f === 'pnpm-lock.yaml' ||
          f.startsWith('packages/tools/src/offline/'),
      ),
  },
  {
    name: 'fixture lock (every committed fixture is listed with its hash)',
    group: 'static',
    command: ['pnpm', 'tools', 'fixtures:check'],
    changed: (files) =>
      files.some((f) => /(?:^|\/)(?:fixtures|vectors)\//.test(f) || f.startsWith('tests/')),
  },
  // Licences (M00-T27; M0 plan 11.5): every installed package and crate has an allowed licence, and the
  // committed notices file that the installers ship is current. The crates are read on Linux only.
  {
    name: 'licences (allow lists, third-party notices current)',
    group: 'static',
    command: ['pnpm', 'tools', 'licences', '--check'],
    changed: (files) =>
      files.some(
        (f) =>
          f === 'pnpm-lock.yaml' ||
          f === 'Cargo.lock' ||
          f === 'rust-toolchain.toml' ||
          f === 'packages/app/THIRD-PARTY-NOTICES.txt' ||
          f.startsWith('packages/app/src/renderer/app/styles/fonts/') ||
          f.startsWith('packages/tools/src/licences/'),
      ),
  },
  {
    name: 'tasks files match the plans (delivery generator --check)',
    group: 'static',
    // `python3` on Linux and in the container; the Windows runner image has `python`.
    command: [
      process.platform === 'win32' ? 'python' : 'python3',
      'tools/delivery/gen_tasks.py',
      '--check',
    ],
    changed: (files) =>
      files.some((f) => f.startsWith('docs/plans/') || f.startsWith('docs/progress/milestones/')),
  },
  // Counter gates (M00-T25; M0 plan 4.8, 5.5, 5.6): in every run on both systems, and not in the local
  // tier. The group builds what its counters read, so CI's build jobs can run it alone; `pnpm bench`
  // without a filter runs the counter cases and the hash rates, and the gate judges them.
  {
    name: 'kernel module (for the build and the counters)',
    group: 'gates',
    command: ['pnpm', 'kernels:build', '--check'],
  },
  { name: 'application build (electron-vite)', group: 'gates', command: ['pnpm', 'build'] },
  { name: 'benchmarks that need no reference machine', group: 'gates', command: ['pnpm', 'bench'] },
  { name: 'benchmark gate (budgets.json)', group: 'gates', command: ['pnpm', 'bench:gate'] },
];

/** A file ESLint reads (the config's own ignore list drops the rest, so a stray match is harmless). */
const lintable = (/** @type {string} */ file) => /\.(?:ts|tsx|mts|cts|js|mjs|cjs)$/.test(file);

/** A file that can change the result of a cargo step. */
const rustInput = (/** @type {string} */ file) =>
  file.startsWith('crates/') ||
  file.startsWith('vendor/cargo/') ||
  file.startsWith('.cargo/') ||
  file === 'Cargo.toml' ||
  file === 'Cargo.lock' ||
  file === 'rust-toolchain.toml' ||
  file === 'clippy.toml' ||
  file === 'rustfmt.toml';

/** A file that can change the result of a Vitest run. */
const vitestInput = (/** @type {string} */ file) =>
  (file.startsWith('packages/') && /\.(?:ts|tsx|json)$/.test(file)) ||
  file.startsWith('crates/kernels-check/vectors/') || // the shared known-answer files (M0 plan 3.9)
  file === 'vitest.config.ts' ||
  file === 'package.json' ||
  file === 'pnpm-lock.yaml';

/** A change after which every file may lint differently. */
const affectsAllLint = (/** @type {string} */ file) =>
  file === 'eslint.config.js' ||
  file === 'package.json' ||
  file === 'pnpm-workspace.yaml' ||
  file === 'pnpm-lock.yaml' ||
  file === 'tsconfig.base.json' ||
  /(?:^|\/)tsconfig[^/]*\.json$/.test(file);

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
/** The merge base of HEAD with `origin/main`, or undefined when there is none (a fresh clone). */
function mergeBase() {
  return git(['merge-base', 'HEAD', 'origin/main'])?.[0];
}

function changedFiles() {
  const base = mergeBase();
  if (base === undefined) return null;
  const committed = git(['diff', '--name-only', base]) ?? [];
  const untracked = git(['ls-files', '--others', '--exclude-standard']) ?? [];
  return [...new Set([...committed, ...untracked])];
}

const args = process.argv.slice(2);
const localTier = args.includes('--changed');
const groupFlag = args.indexOf('--group');
const group = groupFlag === -1 ? null : (args[groupFlag + 1] ?? '');
const known = new Set(steps.map((step) => step.group));
const unknown = args.filter(
  (arg, i) =>
    arg !== '--changed' && arg !== '--group' && !(groupFlag !== -1 && i === groupFlag + 1),
);
if (unknown.length > 0 || (group !== null && !known.has(group))) {
  console.error(
    `check: bad arguments ${args.join(' ')}; use --changed, --group <${[...known].join('|')}>, or nothing`,
  );
  process.exit(2);
}

let selected = group === null ? steps : steps.filter((step) => step.group === group);
const skipped = selected.filter(
  (step) => step.platforms !== undefined && !step.platforms.includes(process.platform),
);
for (const step of skipped) {
  console.log(`check: "${step.name}" runs on ${step.platforms?.join(', ')} only; skipped here`);
}
selected = selected.filter((step) => !skipped.includes(step));
const files = localTier ? changedFiles() : null;
if (localTier) {
  selected = selected.filter((step) => {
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
  const status = run(
    files !== null && step.localCommand !== undefined ? step.localCommand(files) : step.command,
  );
  timings.push({
    name: step.name,
    seconds: (performance.now() - started) / 1000,
    ok: status === 0,
  });
  if (status !== 0) {
    failed = step;
    break;
  }
}

console.log('\n--- timings');
for (const t of timings) {
  console.log(`${t.ok ? 'ok  ' : 'FAIL'} ${t.seconds.toFixed(1).padStart(6)} s  ${t.name}`);
}
// In CI the table also goes to the job summary, so the time of every step is on record (M0 plan R-15).
if (process.env.GITHUB_STEP_SUMMARY) {
  const rows = timings.map(
    (t) => `| ${t.ok ? 'ok' : 'FAIL'} | ${t.seconds.toFixed(1)} | ${t.name} |`,
  );
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    `### pnpm check${group === null ? '' : ` --group ${group}`}\n\n| result | seconds | step |\n|---|---:|---|\n${rows.join('\n')}\n`,
  );
}
const tier = localTier ? 'check:changed' : 'check';
if (failed !== null) {
  console.error(`\n${tier}: FAILED at "${failed.name}"`);
  process.exit(1);
}
console.log(`\n${tier}: ok (${selected.length} of ${steps.length} steps)`);
