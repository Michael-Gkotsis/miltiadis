/**
 * Playwright configuration of the end-to-end suite (M0 plan 10.5;
 * `test-strategy.md` sections 3 and 5).
 *
 * @remarks
 * Owns: the projects `mouse` and `touch` (`pnpm check:full` runs every journey in both), the time
 * limits and where results go.
 * Does not own: starting the application (`fixtures/app.ts`) or the display (`pnpm test:e2e` runs
 * under Xvfb when there is none).
 * Runs in: Node 24 (Playwright's runner).
 *
 * No retries: a journey that fails once is a failure. The `bench` project exists only when
 * `pnpm bench` asks for figures, and `packs` when `packs/look.sh` names packs to look at, so
 * `pnpm test:e2e` runs neither.
 */
import { defineConfig } from '@playwright/test';
import type { InputMode } from './fixtures/app.ts';

const JOURNEYS = '**/*.journey.ts';
const bench =
  process.env['MILTIADIS_BENCH_OUT'] === undefined
    ? []
    : [
        {
          name: 'bench',
          testMatch: '**/bench/*.bench.ts',
          use: { input: 'mouse' as const },
        },
      ];

const packs =
  process.env['MILTIADIS_LOOK_PACKS'] === undefined
    ? []
    : [{ name: 'packs', testMatch: '**/packs/*.pack.ts', use: { input: 'mouse' as const } }];

export default defineConfig<{ input: InputMode }>({
  testDir: './specs',
  outputDir: '../out/playwright',
  // One application at a time: it can draw in software and then takes several cores to do so.
  workers: 1,
  retries: 0,
  forbidOnly: process.env['CI'] !== undefined,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: { trace: 'off', screenshot: 'only-on-failure' },
  projects: [
    { name: 'mouse', testMatch: JOURNEYS, use: { input: 'mouse' } },
    { name: 'touch', testMatch: JOURNEYS, use: { input: 'touch' } },
    ...bench,
    ...packs,
  ],
});
