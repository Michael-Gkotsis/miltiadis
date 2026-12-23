/**
 * What is measured inside the running application (M0 plan 5.1, 5.5, 5.7): the round trip of a
 * setting over the bridge, and the frame intervals of a pan of the empty map. Playwright drives the
 * end-to-end flavour (`packages/app/e2e/specs/bench/pages.bench.ts`), five launches, and hands the
 * figures over in a file; the value of a budget is the median of the launches' figures.
 *
 * The frame figures are those of the application's own frame ring, as the performance overlay shows
 * them (to 0.1 ms). The run with the overlay shown is printed beside the budgets, which are of the
 * run with the overlay hidden.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runPlaywright } from '../../e2e/playwright.ts';
import type { MeasureContext, MeasuredCase } from '../registry.ts';
import { median, statOf } from '../stats.ts';
import { applicationFolder } from './application.ts';

/** The frame figures of one launch. */
interface Frames {
  readonly p95Ms: number;
  readonly p99Ms: number;
  readonly count: number;
}

/** What the spec writes; one entry per launch. */
interface SpecOutput {
  readonly ipcMs?: readonly (readonly number[])[];
  readonly frames?: readonly { readonly hidden: Frames; readonly shown: Frames }[];
}

const IPC = 'ipc.settings-get.roundtrip';
const P95 = 'app.frame.empty-map.p95';
const P99 = 'app.frame.empty-map.p99';

/** Runs the tests of the spec whose title starts with `bench <name>:`. */
function drive(context: MeasureContext, name: 'ipc' | 'frames'): SpecOutput {
  const temporary = mkdtempSync(join(tmpdir(), 'miltiadis-bench-'));
  try {
    const out = join(temporary, 'result.json');
    const env = { MILTIADIS_BENCH_OUT: out, MILTIADIS_E2E_APP: applicationFolder(context) };
    const args = ['--project=bench', '--grep', `bench ${name}:`];
    const status = runPlaywright(context.root, args, env);
    if (status !== 0 || !existsSync(out)) throw new Error(`bench: the ${name} run failed`);
    // SAFETY: written by the spec of this repository just now, in this shape.
    return JSON.parse(readFileSync(out, 'utf8')) as SpecOutput;
  } finally {
    rmSync(temporary, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}

const row = (budgetId: string, perLaunch: readonly number[], samples: number) => ({
  budgetId,
  value: median(perLaunch),
  unit: 'ms',
  samples,
  processRuns: perLaunch.length,
  checksum: null,
  counters: {},
});

export const ipcCase: MeasuredCase = {
  kind: 'measured',
  id: IPC,
  budgetIds: [IPC],
  runtime: 'electron-renderer',
  kernelSet: 'none',
  processes: 1,
  measure(context) {
    const launches = drive(context, 'ipc').ipcMs ?? [];
    const figures = launches.map((times) => statOf(times, 'p95'));
    const samples = launches.reduce((sum, times) => sum + times.length, 0);
    return Promise.resolve([row(IPC, figures, samples)]);
  },
};

export const framesCase: MeasuredCase = {
  kind: 'measured',
  id: 'app.frame.empty-map',
  budgetIds: [P95, P99],
  runtime: 'electron-renderer',
  kernelSet: 'none',
  processes: 1,
  measure(context) {
    const launches = drive(context, 'frames').frames ?? [];
    const of = (side: 'hidden' | 'shown', key: keyof Frames): number[] =>
      launches.map((launch) => launch[side][key]);
    const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);
    const ms = (value: number): string => `${value.toFixed(1)} ms`;
    context.note(
      `empty-map frames with the overlay shown (M0 plan 5.7; not a budget): p95 ${ms(median(of('shown', 'p95Ms')))}, p99 ${ms(median(of('shown', 'p99Ms')))} over ${String(sum(of('shown', 'count')))} frames`,
    );
    const samples = sum(of('hidden', 'count'));
    return Promise.resolve([
      row(P95, of('hidden', 'p95Ms'), samples),
      row(P99, of('hidden', 'p99Ms'), samples),
    ]);
  },
};
