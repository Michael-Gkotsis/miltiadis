/**
 * Cold start and the opening of the catalogue (M0 plan 5.1; PERF-BLD-02): five launches of the
 * packaged application, each with a new profile and with no automation attached. The cold start is
 * the time in the `READY` line (process creation to the first map frame); the opening is the
 * duration of the `storage.opened` record in the diagnostics log of the same launch, which creates
 * and migrates the database. The system's file cache is not emptied between the launches.
 *
 * A launch that reached `READY` has its figures, whatever went wrong after that, such as a quit;
 * what went wrong is recorded as a failure of the run, with the diagnosis of the start.
 */
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DiagnosticRecord } from '@miltiadis/domain';
import { openArtefact } from '../../release/artefact.ts';
import { startOnce } from '../../release/smoke.ts';
import type { MeasuredCase } from '../registry.ts';
import { median } from '../stats.ts';
import { applicationFolder } from './application.ts';

const LAUNCHES = 5;
const COLD = 'app.cold-start.first-map-frame';
const OPEN = 'storage.open-and-migrate';

/** The duration that the launch logged for the opening. */
function openedMs(userData: string): number {
  const log = readFileSync(join(userData, 'diagnostics', 'app-1.jsonl'), 'utf8');
  for (const line of log.split('\n').filter((text) => text !== '')) {
    const { event, data } = DiagnosticRecord.parse(JSON.parse(line));
    if (event === 'storage.opened' && typeof data['ms'] === 'number') return data['ms'];
  }
  throw new Error('bench: the launch logged no duration of the opening');
}

export const launchCase: MeasuredCase = {
  kind: 'measured',
  id: COLD,
  budgetIds: [COLD, OPEN],
  runtime: 'electron-renderer',
  kernelSet: 'none',
  processes: 1,
  async measure(context) {
    const artefact = openArtefact(applicationFolder(context));
    const cold: number[] = [];
    const opening: number[] = [];
    for (let launch = 0; launch < LAUNCHES; launch += 1) {
      const temporary = realpathSync.native(mkdtempSync(join(tmpdir(), 'miltiadis-bench-')));
      try {
        const run = await startOnce(artefact, temporary);
        const problems = run.problems.join('; ');
        if (run.readyMs === undefined) throw new Error(`bench: a launch failed: ${problems}`);
        if (problems !== '') context.fail(`${COLD}: launch ${String(launch + 1)}: ${problems}`);
        cold.push(Number(run.readyMs));
        opening.push(openedMs(run.userData));
      } finally {
        rmSync(temporary, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
      }
    }
    const row = (budgetId: string, times: readonly number[]) => ({
      budgetId,
      value: median(times),
      unit: 'ms',
      samples: times.length,
      processRuns: LAUNCHES,
      checksum: null,
      counters: {},
    });
    return [row(COLD, cold), row(OPEN, opening)];
  },
};
