/**
 * Playwright configuration of the end-to-end suite (M0 plan 10.5;
 * `test-strategy.md` sections 3 and 5).
 *
 * @remarks
 * Owns: the projects `mouse` and `touch` (every journey runs in both on `main`; on a pull request by
 * mouse, and by touch those tagged `@touch`), the time limits and where results go.
 * Does not own: starting the application (`fixtures/app.ts`) or the display (`pnpm test:e2e` runs
 * under Xvfb when there is none).
 * Runs in: Node 24 (Playwright's runner).
 *
 * No retries: a journey that fails once is a failure. The `bench` project exists only when
 * `pnpm bench` asks for figures, so `pnpm test:e2e` does not run it.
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

export default defineConfig<{ input: InputMode }>({
  testDir: './specs',
  outputDir: '../out/playwright',
  // One application at a time: it draws in software on CI and takes several cores to do so.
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
  ],
});
