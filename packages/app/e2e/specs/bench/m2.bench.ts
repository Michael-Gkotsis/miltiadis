/**
 * The figures of M2 that `pnpm bench` takes from the running application (M2 plan 5.1): how soon the
 * height profile follows the pointer, and the frame times of the map while every terrain worker is at work.
 *
 * @remarks
 * Owns: driving the application and handing over the raw figures.
 * Does not own: the scenarios that run inside the page (`src/renderer/app/perf-scenarios/`), the
 * statistics or the budgets (`@miltiadis/tools`, `src/bench/`).
 * Runs in: Node 24 (Playwright's runner), only in the `bench` project.
 *
 * It asserts that the application did the work, never how fast.
 */
// The declaration of `window.perfScenarios` comes with the contract.
import type {} from '../../../src/renderer/app/perf-scenarios/api.ts';
import { expect, test } from '../../fixtures/app.ts';
import {
  forgetPack,
  handOver,
  openPack,
  PACK,
  packOf,
  resize,
  sizeOf,
} from '../../fixtures/bench.ts';

const LAUNCHES = 5;
/** Movements of the loose end of a line, far enough apart in time for the chart to follow each. */
const MOVES = 60;
const MOVE_MS = 80;

test('bench profile-drag: the height profile follows the pointer @exit:M02-X06', async ({
  launch,
}) => {
  test.setTimeout(LAUNCHES * 60_000);
  const drags = [];
  for (let run = 0; run < LAUNCHES; run += 1) {
    const shell = await launch();
    const { page } = shell;
    await resize(shell);
    await openPack(shell, PACK);
    const tool = page.getByRole('button', { name: /^Elevation profile \(/ });
    await expect(tool).toBeEnabled();
    await tool.click();
    const box = await page.getByRole('application', { name: 'Map' }).boundingBox();
    if (box === null) throw new Error('bench: the map has no box');
    const at = (x: number, y: number) => [box.x + box.width * x, box.y + box.height * y] as const;
    await page.mouse.click(...at(0.4, 0.6));
    await page.mouse.move(...at(0.45, 0.6));
    await expect(page.locator('section canvas')).toBeVisible();
    await page.evaluate(() => window.perfScenarios?.startChartLatency('Elevation profile'));
    for (let move = 1; move <= MOVES; move += 1) {
      await page.mouse.move(...at(0.45 + 0.0025 * move, 0.6 - 0.002 * move));
      await page.waitForTimeout(MOVE_MS);
    }
    const times = await page.evaluate(() => window.perfScenarios?.stopChartLatency() ?? []);
    expect(times.length, 'movements that the chart followed').toBeGreaterThan(MOVES / 2);
    drags.push(times);
    await forgetPack(page);
    await shell.quit();
  }
  handOver({ drags, moves: MOVES });
});

test('bench viewshed-running: the frame times while the terrain workers work @exit:M02-X06', async ({
  launch,
}) => {
  test.setTimeout(LAUNCHES * 150_000);
  const { frame, latDeg, lonDeg } = packOf(PACK);
  const paths = [];
  let size = {};
  for (let run = 0; run < LAUNCHES; run += 1) {
    const shell = await launch();
    const { page } = shell;
    await resize(shell);
    await openPack(shell, PACK);
    await expect(page.getByRole('button', { name: /^Viewshed \(/ })).toBeEnabled();
    size = await sizeOf(page);
    await page.evaluate((of) => window.perfScenarios?.keepTerrainBusy(of), frame);
    const figures = await page.evaluate(
      ([lat, lon]) => window.perfScenarios?.playPanZoom(lat, lon),
      [latDeg, lonDeg] as const,
    );
    const viewsheds = await page.evaluate(() => window.perfScenarios?.restTerrain() ?? 0);
    expect(viewsheds, 'viewsheds finished meanwhile').toBeGreaterThan(2);
    paths.push({ intervalsMs: figures?.intervalsMs ?? [], viewsheds });
    await forgetPack(page);
    await shell.quit();
  }
  handOver({ paths, size });
});
