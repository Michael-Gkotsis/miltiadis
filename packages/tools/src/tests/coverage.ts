/**
 * `pnpm tools coverage`: the changed lines of the hot paths that no test runs (`test-strategy.md`
 * change C3; M0 plan 10.1).
 *
 * @remarks
 * Owns: which lines changed since the branch left `main`, and the share of them that ran.
 * Does not own: the floor of 80 % lines per engine package (`coverage.thresholds` in `vitest.config.ts`),
 * which folders are a hot path (`hotPaths` of `tests/budget.json`), or the mutation score (`mutation.ts`),
 * which says whether a test notices a fault in a line it runs.
 * Runs in: Node 24 and 26 only. It reads the report of the last `vitest run --coverage`
 * (`pnpm check --group unit` writes it).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { readTestBudget } from './test-budget.ts';

/** Where the unit group's Vitest step writes its coverage. */
const REPORT = 'test-results/coverage/coverage-final.json';

/** The floor of the plan, taken for the changed lines too. */
const FAIL_UNDER = 80;

/** The part of an Istanbul report that is read here: the statements of each file and how often they ran. */
export type CoverageReport = Readonly<
  Record<
    string,
    {
      readonly statementMap: Readonly<
        Record<string, { readonly start: { readonly line: number } }>
      >;
      readonly s: Readonly<Record<string, number>>;
    }
  >
>;

/** The lines that a `git diff --unified=0` adds or changes, by file. */
export function changedLines(diff: string): ReadonlyMap<string, ReadonlySet<number>> {
  const files = new Map<string, Set<number>>();
  let lines = new Set<number>();
  for (const line of diff.split('\n')) {
    const file = /^\+\+\+ b\/(.*?)\r?$/.exec(line)?.[1];
    if (file !== undefined) files.set(file, (lines = new Set()));
    const hunk = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (hunk === null) continue;
    const first = Number(hunk[1]);
    for (let i = 0; i < Number(hunk[2] ?? 1); i++) lines.add(first + i);
  }
  return files;
}

/**
 * The lines of `folders` on which a statement starts, and those of them that never ran.
 *
 * @param report - The coverage, by path from the repository root with `/`.
 * @param folders - The folders of one hot path.
 * @param changed - The lines to look at; every line when `undefined`.
 */
export function linesNotRun(
  report: CoverageReport,
  folders: readonly string[],
  changed: ReadonlyMap<string, ReadonlySet<number>> | undefined,
): { readonly lines: number; readonly notRun: readonly string[] } {
  const notRun: string[] = [];
  let count = 0;
  for (const [file, { statementMap, s }] of Object.entries(report)) {
    if (!folders.some((folder) => file.startsWith(folder))) continue;
    const ran = new Map<number, boolean>();
    for (const [id, { start }] of Object.entries(statementMap)) {
      if (changed !== undefined && changed.get(file)?.has(start.line) !== true) continue;
      ran.set(start.line, ran.get(start.line) === true || (s[id] ?? 0) > 0);
    }
    count += ran.size;
    for (const [line, isRun] of ran) if (!isRun) notRun.push(`${file}:${String(line)}`);
  }
  return { lines: count, notRun };
}

/** The changes since the merge base with `main`; undefined where the history does not reach it. */
function diffSinceMain(root: string, folders: readonly string[]): string | undefined {
  const git = (...args: string[]): string | undefined => {
    const { status, stdout } = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
    return status === 0 ? stdout : undefined;
  };
  const base = git('merge-base', 'HEAD', 'origin/main')?.trim();
  return base === undefined
    ? undefined
    : git('diff', '--unified=0', '--no-color', '--no-ext-diff', base, '--', ...folders);
}

/**
 * Runs the command.
 *
 * @returns Lines to print and the exit status.
 * @throws Error when there is no coverage report.
 */
export function runCoverage(root: string): {
  readonly output: readonly string[];
  readonly status: number;
} {
  const path = join(root, REPORT);
  if (!existsSync(path)) throw new Error(`coverage: no ${REPORT}; run \`pnpm check --group unit\``);
  // SAFETY: Vitest's `json` reporter writes this shape, with absolute paths.
  const absolute = JSON.parse(readFileSync(path, 'utf8')) as CoverageReport;
  const report = Object.fromEntries(
    Object.entries(absolute).map(([file, entry]) => [
      relative(root, file).split(sep).join('/'),
      entry,
    ]),
  );
  const output: string[] = [];
  let status = 0;
  for (const [name, folders] of Object.entries(readTestBudget(root).hotPaths)) {
    const diff = diffSinceMain(root, folders);
    const { lines, notRun } = linesNotRun(
      report,
      folders,
      diff === undefined ? undefined : changedLines(diff),
    );
    const share = lines === 0 ? 100 : (100 * (lines - notRun.length)) / lines;
    const isLow = share < FAIL_UNDER;
    if (isLow) status = 1;
    const which = diff === undefined ? 'lines (no merge base with main)' : 'changed lines';
    output.push(
      ...notRun.map((line) => `coverage: not run: ${line}`),
      `coverage: hot:${name}, ${String(lines)} ${which}, ${share.toFixed(1)} % run: ${isLow ? `FAILED, under ${String(FAIL_UNDER)} %` : 'ok'}`,
    );
  }
  return { output, status };
}
