/**
 * The figures that `pnpm bench` takes from the running application (M0 plan 5.1, 5.5, 5.7): settings
 * round trips over the bridge, and the frame intervals of a pan of the empty map with the performance
 * overlay hidden and shown.
 *
 * @remarks
 * Owns: driving the application and writing the raw figures to the file that `MILTIADIS_BENCH_OUT`
 * names.
 * Does not own: the statistics, the budgets or the result file (`@miltiadis/tools`, `src/bench/`).
 * Runs in: Node 24 (Playwright's runner), only in the `bench` project.
 *
 * It asserts that the application did the work, never how fast. The frame figures are the overlay's
 * reading of the application's frame ring. A reload empties the ring, so each side of a launch reads
 * only its own pan (and the few frames of the page's start). The pan never pauses, so the bench loads
 * the performance scenarios and holds the motion while it runs: every frame of the pan is in the
 * ring, one that takes over 100 ms too (M1 plan 5.5).
 */
import type { Page } from '@playwright/test';
// The declaration of `window.perfScenarios` comes with the contract.
import type {} from '../../../src/renderer/app/perf-scenarios/api.ts';
import type { Bridge } from '../../../src/preload/bridge.ts';
import { closePackDialog, expect, test } from '../../fixtures/app.ts';
import { handOver } from '../../fixtures/bench.ts';

const LAUNCHES = 5;
/** Calls before the timed ones, and the timed ones, per launch. */
const WARM_UP_CALLS = 100;
const CALLS = 1000;
/** A pan: an arrow key often enough that the map never comes to rest. */
const PAN_MS = 10_000;
const PRESS_MS = 100;
/** The overlay writes four times a second. */
const SETTLE_MS = 600;

/** The time of each `settings.get` of the bridge, in milliseconds. */
const roundTrips = async (counts: { warmUp: number; calls: number }): Promise<number[]> => {
  // SAFETY: the preload puts the bridge on every page of the application.
  const { bridge } = window as unknown as { bridge: Bridge };
  const times: number[] = [];
  for (let i = -counts.warmUp; i < counts.calls; i += 1) {
    const started = performance.now();
    // SAFETY: every channel answers with a result (M0 plan 7.4).
    const read = (await bridge.settings.get('ui.locale')) as { readonly ok: boolean };
    const ms = performance.now() - started;
    if (!read.ok) throw new Error('bench: a settings read failed');
    if (i >= 0) times.push(ms);
  }
  return times;
};

const overlayOf = (page: Page) => page.getByRole('region', { name: 'Performance overlay' });

/** Moves the map without a pause, so that it draws frame after frame. */
async function pan(page: Page): Promise<void> {
  // A system that asks for less motion would make the map jump instead of gliding.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.getByRole('application', { name: 'Map' }).locator('canvas').focus();
  await page.addScriptTag({ url: 'app://bundle/assets/perf-scenarios.js', type: 'module' });
  await page.waitForFunction(() => window.perfScenarios !== undefined);
  await page.evaluate(() => window.perfScenarios?.holdMotion());
  const end = Date.now() + PAN_MS;
  while (Date.now() < end) {
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(PRESS_MS);
  }
  await page.waitForTimeout(SETTLE_MS);
  await page.evaluate(() => window.perfScenarios?.releaseMotion());
}

/** The percentiles and the count of the frame ring, as the overlay writes them. */
async function figures(page: Page) {
  const overlay = overlayOf(page);
  await expect(overlay).toContainText(/\d \/ [\d.,]+ \/ [\d.,]+ ms/);
  const text = await overlay.innerText();
  const percentiles = /([\d.,]+) \/ ([\d.,]+) \/ ([\d.,]+) ms/.exec(text);
  const over = /[\d,]+ of ([\d,]+)/.exec(text);
  const number = (written: string | undefined): number => Number(written?.replaceAll(',', ''));
  const found = {
    p95Ms: number(percentiles?.[2]),
    p99Ms: number(percentiles?.[3]),
    count: number(over?.[1]),
  };
  expect(found.count, 'frames of the pan').toBeGreaterThan(50);
  return found;
}

test('bench ipc: settings.get round trips over the bridge @exit:M00-X09', async ({ launch }) => {
  test.setTimeout(LAUNCHES * 60_000);
  const ipcMs: number[][] = [];
  for (let run = 0; run < LAUNCHES; run += 1) {
    const shell = await launch();
    ipcMs.push(await shell.page.evaluate(roundTrips, { warmUp: WARM_UP_CALLS, calls: CALLS }));
    await shell.quit();
  }
  handOver({ ipcMs });
});

test('bench frames: a pan of the empty map, overlay hidden and shown @exit:M00-X09', async ({
  launch,
}) => {
  test.setTimeout(LAUNCHES * 90_000);
  const frames = [];
  for (let run = 0; run < LAUNCHES; run += 1) {
    const shell = await launch();
    const { page } = shell;
    await expect(overlayOf(page)).toHaveCount(0);
    await pan(page);
    // Shown only now: it reads what the ring gathered without it.
    await page.keyboard.press('Control+Alt+KeyP');
    const hidden = await figures(page);
    // The setting is kept, so the page starts with the overlay and with an empty ring.
    await page.reload();
    await expect(page.locator('[data-zoom-milli]')).toBeVisible();
    await closePackDialog(page);
    await expect(overlayOf(page)).toBeVisible();
    await pan(page);
    const shown = await figures(page);
    await page.keyboard.press('Control+Alt+KeyP');
    await expect(overlayOf(page)).toHaveCount(0);
    frames.push({ hidden, shown });
    await shell.quit();
  }
  handOver({ frames });
});
