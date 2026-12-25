/**
 * The rule that a kernel changes in three places at once: Rust, its TypeScript twin and a vector (M2 plan
 * 8.3; WASM-41). `pnpm tools kernel:triplets`.
 *
 * @remarks
 * Owns: `tripletProblems`, the rule on a list of changed files, and the command that reads them from git.
 * Does not own: whether the three agree (the parity tests and `cargo test`).
 * Runs in: Node 24 and 26 only.
 */
import { execFileSync } from 'node:child_process';

/** A kernel by the files that hold it: `crates/tk-core/src/<rust>.rs`, `kernels/ts/<ts>.ts`, its vectors. */
const KERNEL_FILES = [
  { rust: 'crc32', ts: 'crc32', vectors: 'tile-codec' },
  { rust: 'inflate', ts: 'inflate', vectors: 'tile-codec' },
  { rust: 'los', ts: 'los', vectors: 'los' },
  { rust: 'predictor', ts: 'predictor', vectors: 'tile-codec' },
  { rust: 'pyramid', ts: 'pyramid', vectors: 'pyramid' },
  { rust: 'tile_cursor', ts: 'tile-cursor', vectors: 'los' },
  { rust: 'viewshed_r2', ts: 'viewshed-r2', vectors: 'viewshed-r2' },
  { rust: 'viewshed_r3', ts: 'viewshed-r3', vectors: 'viewshed-r3' },
  { rust: 'classify', ts: 'classify', vectors: 'viewshed-r3' },
  { rust: 'exposure', ts: 'exposure', vectors: 'exposure' },
  { rust: 'slope', ts: 'slope', vectors: 'slope' },
  { rust: 'sample', ts: 'sample', vectors: 'sample' },
  { rust: 'window', ts: 'window', vectors: 'viewshed-r2' },
  { rust: 'upsample', ts: 'upsample', vectors: 'upsample' },
] as const;

/** The line in a commit message that says that a kernel gives the same answers as before. */
export const UNCHANGED = 'Kernel-Behaviour: unchanged';

/** The kernels of which `files` changes one or two of the three parts, one line each. */
export function tripletProblems(files: readonly string[], isUnchanged: boolean): string[] {
  if (isUnchanged) return [];
  const has = (path: string): boolean => files.includes(path);
  return KERNEL_FILES.flatMap(({ rust, ts, vectors }) => {
    const parts = {
      [`crates/tk-core/src/${rust}.rs`]: false,
      [`packages/terrain/src/kernels/ts/${ts}.ts`]: false,
      [`crates/kernels-check/vectors/${vectors}.json`]: false,
    };
    const paths = Object.keys(parts);
    const [rustPath = '', tsPath = ''] = paths;
    // A vector alone adds a case, which needs no change of the kernel.
    if (!has(rustPath) && !has(tsPath)) return [];
    const missing = paths.filter((path) => !has(path));
    return missing.length === 0 ? [] : [`${rust}: changed without ${missing.join(' and ')}`];
  });
}

const git = (root: string, args: readonly string[]): string =>
  execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });

/** Checks what the branch and the working tree change against `origin/main`. */
export function runTripletCheck(root: string): number {
  const base = git(root, ['merge-base', 'HEAD', 'origin/main']).trim();
  const files = git(root, ['diff', '--name-only', base]).split('\n');
  const isUnchanged = git(root, ['log', '--format=%B', `${base}..HEAD`])
    .split('\n')
    .includes(UNCHANGED);
  const problems = tripletProblems(files, isUnchanged);
  for (const problem of problems) console.error(`kernel:triplets: ${problem}`);
  if (problems.length > 0) {
    console.error(
      `kernel:triplets: change all three, or say "${UNCHANGED}" on a line of the commit message`,
    );
    return 1;
  }
  console.log('kernel:triplets: ok');
  return 0;
}
