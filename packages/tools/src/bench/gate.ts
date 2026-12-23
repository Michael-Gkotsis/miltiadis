/**
 * `pnpm bench:gate`: the verdict on each budget for one result file (M0 plan 4.8, 5.5; shared
 * decisions 6.1).
 *
 * @remarks
 * Owns: the rules of the three gate kinds in their two modes, and the Markdown table.
 * Does not own: measuring (`harness.ts`), the statistics (`stats.ts`) or the files (`files.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * Off the reference machine, the default and the mode of CI, `counter` and `ci-ratio` rows gate and
 * a `ref-machine` row is not evaluated. With `--ref` every row gates. A budget without a result fails
 * and a result without a budget fails, so no benchmark is dropped quietly. Timings measured on Windows
 * never gate until a Windows reference machine exists; counters gate there too.
 *
 * @see docs/plans/M00-foundations.md section 4.8
 */
import { appendFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { BenchResult, PerfBudget } from '@miltiadis/domain';
import {
  baseFileOf,
  loadBaseline,
  loadBudgets,
  loadReference,
  newestResult,
  readResult,
} from './files.ts';
import { compareRatio, median } from './stats.ts';

type Rows = BenchResult['results'];

/** What the gate judges. */
export interface GateInput {
  readonly budgets: readonly PerfBudget[];
  readonly results: Rows;
  /** The runs of the base build, in the order of the pairs; `null` without a ratio run. */
  readonly base: Rows | null;
  /** The committed baseline of this machine, or `null`. */
  readonly baseline: Rows | null;
  /** True for `--ref`: the results are those of the reference machine. */
  readonly isReference: boolean;
  readonly isWindows: boolean;
}

export type Verdict = 'pass' | 'FAIL' | 'not evaluated';

/** The verdict on one budget. */
export interface GateRow {
  readonly id: string;
  readonly unit: string;
  readonly value: number | null;
  readonly budget: number | null;
  /** What the value was compared with: the committed baseline, or the median of the base build. */
  readonly baseline: number | null;
  readonly verdict: Verdict;
  readonly note: string;
}

const meets = (value: number, limit: number, compare: PerfBudget['compare']): boolean =>
  compare === 'eq' ? value === limit : compare === 'max' ? value <= limit : value >= limit;

/** Whether `value` is worse than `baseline` by more than the budget's `regress`. */
function regressed(value: number, baseline: number, { compare, regress }: PerfBudget): boolean {
  if (compare === 'eq') return value !== baseline;
  return compare === 'max' ? value > baseline * (1 + regress) : value < baseline * (1 - regress);
}

const valuesOf = (rows: Rows | null, id: string): number[] =>
  (rows ?? []).filter((row) => row.budgetId === id).map((row) => row.value);

function judgeBudget(budget: PerfBudget, input: GateInput): GateRow {
  const { id, unit, gate, compare } = budget;
  const values = valuesOf(input.results, id);
  const value = values.length === 0 ? null : median(values);
  const row = (verdict: Verdict, note = '', baseline: number | null = null): GateRow => ({
    id,
    unit,
    value,
    budget: budget.budget,
    baseline,
    verdict,
    note,
  });
  const offReference = gate === 'ref-machine' && !input.isReference;
  if (value === null) {
    return offReference
      ? row('not evaluated', 'needs the reference machine')
      : row('FAIL', 'no result');
  }
  const units = input.results.filter((result) => result.budgetId === id).map((r) => r.unit);
  if (units.some((found) => found !== unit)) return row('FAIL', `the result is in ${units.join()}`);
  if (gate === 'counter') {
    // Zero tolerance on every machine: each result, not their median.
    const limit = budget.budget;
    const ok = limit === null || values.every((found) => meets(found, limit, compare));
    return row(ok ? 'pass' : 'FAIL', ok ? '' : 'the counter is off');
  }
  if (input.isWindows) return row('not evaluated', 'Windows timings do not gate');
  if (offReference) return row('not evaluated', 'off the reference machine');
  const over = budget.budget !== null && !meets(value, budget.budget, compare);

  if (gate === 'ci-ratio') {
    const base = valuesOf(input.base, id);
    if (base.length === 0) {
      return row(
        'not evaluated',
        input.base === null ? 'no base' : 'the base has no result for it',
      );
    }
    if (base.length !== values.length) {
      return row(
        'FAIL',
        `${String(values.length)} runs against ${String(base.length)} of the base`,
      );
    }
    const found = compareRatio(base, values, {
      higherIsBetter: compare === 'min',
      regress: budget.regress,
    });
    const note = `ratio ${found.ratio.toFixed(2)}, 95 % ${found.low.toFixed(2)} to ${found.high.toFixed(2)}`;
    return row(found.isRegression || over ? 'FAIL' : 'pass', note, median(base));
  }

  const committed = valuesOf(input.baseline, id);
  const baseline = committed.length === 0 ? null : median(committed);
  if (over) return row('FAIL', 'over the budget', baseline);
  if (baseline !== null && regressed(value, baseline, budget)) {
    return row('FAIL', 'worse than the baseline', baseline);
  }
  return row('pass', baseline === null ? 'no baseline' : '', baseline);
}

/** One row per budget, then one per result that no budget names. */
export function judge(input: GateInput): GateRow[] {
  const known = new Set(input.budgets.map((budget) => budget.id));
  const unknown = [...new Set(input.results.map((result) => result.budgetId))]
    .filter((id) => !known.has(id))
    .map((id): GateRow => {
      const value = median(valuesOf(input.results, id));
      const none = { budget: null, baseline: null, unit: '' };
      return { id, value, ...none, verdict: 'FAIL', note: 'no budget has this id' };
    });
  return [...input.budgets.map((budget) => judgeBudget(budget, input)), ...unknown];
}

/** Four significant digits, whole numbers in full. */
export function formatValue(value: number | null, unit: string): string {
  if (value === null) return '-';
  const text = Number.isInteger(value) ? String(value) : String(Number(value.toPrecision(4)));
  return `${text} ${unit}`.trim();
}

/** The table of the verdicts, as Markdown. */
export function renderTable(rows: readonly GateRow[]): string {
  const line = (cells: readonly string[]): string => `| ${cells.join(' | ')} |`;
  return [
    line(['id', 'value', 'budget', 'baseline', 'verdict']),
    line(['---', '---:', '---:', '---:', '---']),
    ...rows.map((row) =>
      line([
        row.id,
        formatValue(row.value, row.unit),
        formatValue(row.budget, row.unit),
        formatValue(row.baseline, row.unit),
        row.note === '' ? row.verdict : `${row.verdict} (${row.note})`,
      ]),
    ),
  ].join('\n');
}

const USAGE = 'bench:gate [--ref] [result file]';

/**
 * Runs the command on the newest result file, or on the one that is named.
 *
 * @returns Lines to print and the exit status.
 */
export function runGate(
  root: string,
  args: readonly string[],
): { readonly output: readonly string[]; readonly status: number } {
  const isReference = args.includes('--ref');
  const files = args.filter((arg) => arg !== '--ref');
  if (files.length > 1 || files.some((arg) => arg.startsWith('--'))) throw new Error(USAGE);
  const named = files[0];
  const file = named === undefined ? newestResult(root) : resolve(named);
  if (file === null) throw new Error('bench:gate: no result file; run `pnpm bench` first');
  const result = readResult(file);
  if (isReference) {
    const reference = loadReference(root);
    // Without a committed profile there is no reference machine: `undefined` equals no id.
    if (result.hardwareProfileId !== reference?.profileId) {
      throw new Error(
        'bench:gate --ref: the results are not of the reference machine (its profile id differs or is not committed)',
      );
    }
  }
  const baseFile = baseFileOf(file);
  const rows = judge({
    budgets: loadBudgets(root),
    results: result.results,
    base: existsSync(baseFile) ? readResult(baseFile).results : null,
    baseline: loadBaseline(root, result.hardwareProfileId)?.results ?? null,
    isReference,
    isWindows: process.platform === 'win32',
  });
  const failed = rows.filter((row) => row.verdict === 'FAIL').length;
  const title = `Benchmark gate, run ${result.runId} on commit ${result.commit}${isReference ? ', reference machine' : ''}`;
  const summary =
    failed === 0 ? 'bench:gate: ok' : `bench:gate: FAILED, ${String(failed)} of the rows above`;
  const table = renderTable(rows);
  const stepSummary = process.env['GITHUB_STEP_SUMMARY'];
  if (stepSummary) {
    appendFileSync(stepSummary, `### ${title}\n\n${table}\n\n${summary}\n\n`);
  }
  return { output: [title, '', table, '', summary], status: failed === 0 ? 0 : 1 };
}
