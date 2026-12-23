/**
 * `pnpm test:e2e`: the journeys, each start of them watched by Chromium's network log (M0 plan 10.6,
 * layer 2: the probe and both dialogs).
 *
 * @remarks
 * Owns: the folder that the journeys' launch fixture writes its logs into (`MILTIADIS_NETLOG_DIR`, one
 * log for each start) and the scan of every log when Playwright has ended: a finding, or a run that
 * left no log, fails the command.
 * Does not own: the launch (`packages/app/e2e/fixtures/app.ts`, which `tools` may not import and which
 * may not import `tools`), what a finding is (`netlog-scan.ts`) or running Playwright
 * (`../e2e/playwright.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * The end-to-end flavour differs from the release in one fuse, and Playwright's own connection to it
 * is not traffic of the application. The release flavour is watched by `zero-request.ts`.
 */
import { mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runPlaywright } from '../e2e/playwright.ts';
import { scanNetLog } from './netlog-scan.ts';

/** Playwright options that run no test. */
const NO_RUN = ['--list', '--help', '-h'];

/** Runs `playwright test` with `args` and returns its exit status, or 1 for a finding in a log. */
export function runJourneys(root: string, args: readonly string[]): number {
  const folder = realpathSync.native(mkdtempSync(join(tmpdir(), 'miltiadis-netlog-')));
  try {
    const status = runPlaywright(root, args, { MILTIADIS_NETLOG_DIR: folder });
    if (args.some((arg) => NO_RUN.includes(arg))) return status;
    const logs = readdirSync(folder).sort();
    const findings = logs.flatMap((name) =>
      scanNetLog(readFileSync(join(folder, name), 'utf8')).findings.map(
        (finding) => `${name}: ${finding}`,
      ),
    );
    if (logs.length === 0) findings.push('no network log was written: nothing was watched');
    for (const finding of findings) console.error(`offline: ${finding}`);
    console.log(
      `offline: ${String(logs.length)} network log(s) of the journeys scanned, ${String(findings.length)} finding(s)`,
    );
    return findings.length === 0 ? status : status || 1;
  } finally {
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}
