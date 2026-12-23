/**
 * The files of the benchmarks: the budgets, the result files, the committed baselines, the reference
 * profile and the machine's own hardware profile (M0 plan 3.1 to 3.3, 4.8).
 *
 * @remarks
 * Owns: where each file lies, reading it against its schema, and the text form of a result file.
 * Does not own: what is in them (`harness.ts` writes results, people write budgets and commit
 * baselines) or the judging (`gate.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * SECURITY: the profile's path holds the user's name, so no message and no result file repeats it.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { BenchResult, BudgetFile, HardwareProfile, type PerfBudget } from '@miltiadis/domain';

/** Relative to the repository root. */
export const BUDGETS_FILE = 'packages/tools/src/bench/budgets.json';
export const BASELINES_DIR = 'packages/tools/src/bench/baselines';
/** The profile of the reference machine, committed at stop A. */
export const REFERENCE_FILE = `${BASELINES_DIR}/reference.hardware-profile.json`;
/** Where `pnpm bench` writes; not committed. */
export const RESULTS_DIR = 'bench-results';
/** What the file of a base build's runs ends with, beside the result file of a ratio run. */
const BASE_SUFFIX = '.base.json';

const json = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'));

/** The budgets of the repository at `root`. */
export function loadBudgets(root: string): readonly PerfBudget[] {
  return BudgetFile.parse(json(join(root, BUDGETS_FILE))).budgets;
}

/** The profile the application wrote into its user-data folder, or the file that is named. */
export function loadProfile(named: string | undefined): HardwareProfile | null {
  if (named !== undefined) {
    const file = resolve(named);
    if (!existsSync(file)) throw new Error(`bench: no profile file ${basename(file)}`);
    return HardwareProfile.parse(json(file));
  }
  const config =
    process.platform === 'win32'
      ? (process.env['APPDATA'] ?? join(homedir(), 'AppData', 'Roaming'))
      : (process.env['XDG_CONFIG_HOME'] ?? join(homedir(), '.config'));
  const file = join(config, 'Miltiadis', 'hardware-profile.json');
  if (!existsSync(file)) return null;
  const read = HardwareProfile.safeParse(json(file));
  return read.success ? read.data : null;
}

/** The reference machine's profile, or `null` before stop A. */
export function loadReference(root: string): HardwareProfile | null {
  const file = join(root, REFERENCE_FILE);
  return existsSync(file) ? HardwareProfile.parse(json(file)) : null;
}

export function readResult(file: string): BenchResult {
  return BenchResult.parse(json(file));
}

/** The newest committed baseline of this machine, or `null`. */
export function loadBaseline(root: string, profileId: string | null): BenchResult | null {
  const folder = join(root, BASELINES_DIR);
  if (profileId === null || !existsSync(folder)) return null;
  const found = readdirSync(folder)
    .filter((name) => name.endsWith('.json') && join(folder, name) !== join(root, REFERENCE_FILE))
    .map((name) => readResult(join(folder, name)))
    .filter((result) => result.hardwareProfileId === profileId)
    .sort((a, b) => a.startedAtMs - b.startedAtMs);
  return found.at(-1) ?? null;
}

/** The file of the base runs that belongs to a result file. */
export const baseFileOf = (file: string): string => file.replace(/\.json$/, BASE_SUFFIX);

/** The newest result file of the repository; run ids start with their time, so names sort by it. */
export function newestResult(root: string): string | null {
  const folder = join(root, RESULTS_DIR);
  if (!existsSync(folder)) return null;
  const names = readdirSync(folder)
    .filter((name) => name.endsWith('.json') && !name.endsWith(BASE_SUFFIX))
    .sort();
  const newest = names.at(-1);
  return newest === undefined ? null : join(folder, newest);
}

/** Writes a result file after checking it against its schema: keys sorted, LF, UTF-8. */
export function writeResult(file: string, result: BenchResult): void {
  const sorted = JSON.stringify(
    BenchResult.parse(result),
    (_key, value: unknown) =>
      value !== null && typeof value === 'object' && !Array.isArray(value)
        ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
        : value,
    2,
  );
  mkdirSync(resolve(file, '..'), { recursive: true });
  writeFileSync(file, `${sorted}\n`);
}
