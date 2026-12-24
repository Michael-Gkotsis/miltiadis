/**
 * Running one bench spec of the application and reading what it handed over (M0 plan 5.5).
 *
 * @remarks
 * Owns: starting the tests of the `bench` project whose title starts with `bench <name>:` and reading
 * the JSON file that `MILTIADIS_BENCH_OUT` named to them.
 * Does not own: the specs (`packages/app/e2e/specs/bench/`) or what a case makes of the figures.
 * Runs in: Node 24 and 26 only.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runPlaywright } from '../../e2e/playwright.ts';

/**
 * Drives the application and returns what the spec wrote, parsed; the caller knows its shape.
 *
 * @throws When the spec failed or wrote nothing; what it printed says why.
 */
export function drive(root: string, name: string, env: Readonly<Record<string, string>>): unknown {
  const temporary = mkdtempSync(join(tmpdir(), 'miltiadis-bench-'));
  try {
    const out = join(temporary, 'result.json');
    const args = ['--project=bench', '--grep', `bench ${name}:`];
    const status = runPlaywright(root, args, { ...env, MILTIADIS_BENCH_OUT: out });
    if (status !== 0 || !existsSync(out)) throw new Error(`bench: the ${name} run failed`);
    return JSON.parse(readFileSync(out, 'utf8'));
  } finally {
    rmSync(temporary, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}
