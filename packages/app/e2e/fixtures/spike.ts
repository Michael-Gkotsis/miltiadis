/**
 * The hand-over of a spike that Playwright drives to the spike launcher (M0 plan 3.10, 10.4).
 *
 * @remarks
 * Owns: the file the launcher reads (`MILTIADIS_SPIKE_OUT`), in the shape the launcher already reads
 * from a spike page, and the runtime versions of the application under test.
 * Does not own: the report and its record (`@miltiadis/tools`, `src/spikes/`, the one writer) or the
 * criteria (each spike spec).
 * Runs in: Node 24 (Playwright's runner).
 */
import { writeFileSync } from 'node:fs';
import { stripVTControlCharacters } from 'node:util';
import { expect, type ElectronApplication } from '@playwright/test';

/** What a spike measured and decided. */
export interface SpikeResult {
  readonly outcome: 'pass' | 'fail' | 'fallback-taken' | 'not-run';
  readonly measured: Readonly<Record<string, number | boolean | string>>;
  readonly note: string;
}

/** The runtime of the application under test, as the report names it. */
const versionsOf = (app: ElectronApplication): Promise<Record<string, string>> =>
  app.evaluate(() => ({
    electron: process.versions.electron,
    chromium: process.versions.chrome,
    node: process.versions.node,
    v8: process.versions.v8,
    sqlite: process.versions['sqlite'] ?? 'unknown',
  }));

/**
 * Runs the measurement, writes its result for the launcher and fails the test when the outcome is
 * `fail`; an error on the way is such an outcome. `measure` calls `seen` with each application it
 * launches.
 */
export async function recordSpike(
  measure: (seen: (app: ElectronApplication) => Promise<void>) => Promise<SpikeResult>,
): Promise<void> {
  const file = process.env['MILTIADIS_SPIKE_OUT'];
  if (file === undefined) throw new Error('spike: run it with `pnpm spike <id>`');
  let versions: Record<string, string> = {};
  let result: SpikeResult;
  try {
    result = await measure(async (app) => {
      versions = await versionsOf(app);
    });
  } catch (error) {
    const text = stripVTControlCharacters(error instanceof Error ? error.message : String(error));
    const note = `error: ${text}`;
    result = { outcome: 'fail', measured: {}, note: note.slice(0, 380) };
  }
  writeFileSync(file, JSON.stringify({ page: result, versions }));
  expect(result.outcome, result.note).not.toBe('fail');
}
