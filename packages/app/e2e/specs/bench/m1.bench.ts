/**
 * The figures of M1 that `pnpm bench` takes from the running application (M1 plan 5.1, 5.5): the
 * counters of an opened pack and of the instanced point path, the frame times of the scripted camera
 * path, the time to open a pack, the input latency of a measuring drag and R-1000.
 *
 * @remarks
 * Owns: driving the application and writing the raw figures to the file that `MILTIADIS_BENCH_OUT`
 * names.
 * Does not own: the scenarios that run inside the page (`src/renderer/app/perf-scenarios/`), the
 * statistics, the budgets or the result file (`@miltiadis/tools`, `src/bench/`).
 * Runs in: Node 24 (Playwright's runner), only in the `bench` project.
 *
 * It asserts that the application did the work, never how fast. The timed cases use the pack that
 * `MILTIADIS_BENCH_PACK` names, else the fixture pack; the counters are those of the fixture pack,
 * in the build of `pnpm build`.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
// The declaration of `window.perfScenarios` comes with the contract.
import type {
  R1000Figures,
  R1000Request,
  R1000Run,
} from '../../../src/renderer/app/perf-scenarios/api.ts';
import type { Bridge } from '../../../src/preload/bridge.ts';
import { expect, test, type Shell } from '../../fixtures/app.ts';
import { handOver } from '../../fixtures/bench.ts';
import { createTouch, type Point } from '../../fixtures/touch.ts';

const FIXTURE = fileURLToPath(new URL('../../fixtures/packs/fixture-tiny.tpack', import.meta.url));
const PACK = process.env['MILTIADIS_BENCH_PACK'] ?? FIXTURE;
const LAUNCHES = 5;
/** R-1000 runs twelve times a launch, so it takes fewer launches. */
const R1000_LAUNCHES = 3;
/** A run of R-1000 with the view still; a run on the scripted path lasts as long as the path. */
const STILL_MS = 10_000;
/** The content of the window in every run that is timed, so that every machine draws the same. */
const SIZE = { width: 1440, height: 900 };
/** Measuring drags of one launch, by each input. */
const DRAGS = 4;
/** Movements of one drag, one each 16 ms. */
const PACE = { steps: 60, stepMs: 16 };

/** What a bench needs of a pack's manifest. */
function packOf(folder: string) {
  const { name, extentE7, frame } = JSON.parse(
    readFileSync(join(folder, 'manifest.json'), 'utf8'),
  ) as {
    name: string;
    extentE7: Record<'minLatE7' | 'maxLatE7' | 'minLonE7' | 'maxLonE7', number>;
    frame: R1000Request['frame'];
  };
  const { minLatE7, maxLatE7, minLonE7, maxLonE7 } = extentE7;
  return {
    name,
    frame,
    latDeg: (minLatE7 + maxLatE7) / 2e7,
    lonDeg: (minLonE7 + maxLonE7) / 2e7,
  };
}

/** Answers main's folder dialog with `folder`. */
async function choose(shell: Shell, folder: string): Promise<void> {
  await shell.app.evaluate(({ dialog }, chosen) => {
    dialog.showOpenDialog = () => Promise.resolve({ canceled: false, filePaths: [chosen] });
  }, folder);
}

/** Loads the scenarios beside the application, as nothing of it does. */
async function loadScenarios(page: Page): Promise<void> {
  await page.addScriptTag({ url: 'app://bundle/assets/perf-scenarios.js', type: 'module' });
  await page.waitForFunction(() => window.perfScenarios !== undefined);
}

/** Presses what opens a pack and answers the milliseconds to its first complete frame. */
async function timedOpen(shell: Shell, button: string): Promise<number> {
  const { page } = shell;
  await page.evaluate(() => window.perfScenarios?.watchPackOpen());
  await shell.press(page.getByRole('button', { name: button, exact: true }));
  const ms = await page.evaluate(() => window.perfScenarios?.packOpenMs());
  await expect(page.getByRole('dialog')).toBeHidden();
  if (ms === undefined) throw new Error('bench: the page lost its scenarios');
  return ms;
}

const untilQuiet = (page: Page, quietMs: number): Promise<boolean | undefined> =>
  page.evaluate((quiet) => window.perfScenarios?.untilQuiet(quiet, 60_000), quietMs);

/** Opens the pack of `folder` from its folder and waits until it is drawn and the map rests. */
async function openPack(shell: Shell, folder: string): Promise<void> {
  await loadScenarios(shell.page);
  await choose(shell, folder);
  await shell.press(shell.page.getByRole('button', { name: 'Open terrain pack…' }));
  await timedOpen(shell, 'Open folder…');
  await untilQuiet(shell.page, 1000);
}

async function resize(shell: Shell): Promise<void> {
  await shell.app.evaluate(({ BrowserWindow }, { width, height }) => {
    BrowserWindow.getAllWindows()[0]?.setContentSize(width, height);
  }, SIZE);
}

const sizeOf = (page: Page) =>
  page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }));

test('bench counters: header reads, frames at rest, and the instanced path @exit:M01-X01', async ({
  launch,
}) => {
  test.setTimeout(180_000);
  const shell = await launch({ unpackaged: true });
  const { page } = shell;
  let headerReads = 0;
  page.on('request', (request) => {
    // The first 16 KiB of an archive: its header and root directory.
    if (request.headers()['range'] === 'bytes=0-16383') headerReads += 1;
  });
  await openPack(shell, FIXTURE);
  await untilQuiet(page, 2000);
  const frames = () => page.evaluate(() => window.perfScenarios?.frameCount() ?? Number.NaN);
  const before = await frames();
  expect(before, 'frames drawn of the pack').toBeGreaterThan(0);
  await page.waitForTimeout(5000);
  const idleFrames = (await frames()) - before;
  const { frame, latDeg, lonDeg } = packOf(FIXTURE);
  const pathB = await page.evaluate((request) => window.perfScenarios?.countPathB(request), {
    frame,
    anchor: { latDeg, lonDeg },
  });
  handOver({ counters: { headerReads, idleFrames, pathB } });
  await shell.quit();
});

test('bench pan-zoom: the frame times of the scripted camera path @exit:M01-X06', async ({
  launch,
}) => {
  test.setTimeout(LAUNCHES * 150_000);
  const { latDeg, lonDeg } = packOf(PACK);
  const paths = [];
  let size = SIZE;
  for (let run = 0; run < LAUNCHES; run += 1) {
    // Every launch after the first reopens the pack by itself unless the choice is forgotten.
    const shell = await launch();
    const { page } = shell;
    await resize(shell);
    await openPack(shell, PACK);
    // Every base layer and the grid are on in a new profile.
    for (const layer of await page.getByRole('switch').all()) await expect(layer).toBeChecked();
    size = await sizeOf(page);
    const figures = await page.evaluate(
      ([lat, lon]) => window.perfScenarios?.playPanZoom(lat, lon),
      [latDeg, lonDeg] as const,
    );
    expect(figures?.intervalsMs.length ?? 0).toBeGreaterThan(0);
    paths.push(figures);
    await forgetPack(page);
    await shell.quit();
  }
  handOver({ paths, size });
});

/** So that the next launch with this profile starts with no pack on its map. */
async function forgetPack(page: Page): Promise<void> {
  await page.evaluate(() =>
    // SAFETY: the preload puts the bridge on every page of the application.
    (window as unknown as { bridge: Bridge }).bridge.settings.set('library.lastPack', null),
  );
}

test('bench pack-open: from the request to the first complete frame @exit:M01-X06', async ({
  launch,
}) => {
  test.setTimeout(LAUNCHES * 90_000);
  const { name } = packOf(PACK);
  const opens = [];
  for (let run = 0; run < LAUNCHES; run += 1) {
    const shell = await launch();
    const { page } = shell;
    await resize(shell);
    await loadScenarios(page);
    await choose(shell, PACK);
    await shell.press(page.getByRole('button', { name: 'Open terrain pack…' }));
    // The library of the profile keeps the folder for the later launches.
    if (run === 0) {
      await shell.press(page.getByRole('button', { name: 'Add library folder…' }));
    }
    // Cold: the first pack of this process, from its row of the library (`packs:open`).
    const coldMs = await timedOpen(shell, `Open ${name}`);
    await untilQuiet(page, 1000);
    // Warm: the same pack again in the same process, from its folder. Its time starts at main's answer.
    await shell.press(page.getByRole('button', { name: 'Open terrain pack…' }));
    const warmMs = await timedOpen(shell, 'Open folder…');
    opens.push({ coldMs, warmMs });
    await forgetPack(page);
    await shell.quit();
  }
  handOver({ opens });
});

/** The ends of the drags, well inside the map and clear of the parts around it. */
async function ends(page: Page): Promise<{ from: Point; to: Point }> {
  const box = await page.getByRole('application', { name: 'Map' }).boundingBox();
  if (box === null) throw new Error('bench: the map has no box');
  const at = (x: number, y: number): Point => ({
    x: box.x + box.width * x,
    y: box.y + box.height * y,
  });
  return { from: at(0.3, 0.7), to: at(0.7, 0.35) };
}

/** Takes the latency of `DRAGS` drags by `drag`, each a distance that is then dismissed. */
async function latency(page: Page, drag: () => Promise<void>): Promise<readonly number[]> {
  const readout = page.locator('[data-measure="main"]');
  await page.evaluate(() => window.perfScenarios?.startDragLatency());
  for (let i = 0; i < DRAGS; i += 1) {
    await drag();
    await expect(readout).toHaveText(/\d k?m\b/);
    await page.keyboard.press('Escape');
  }
  const times = await page.evaluate(() => window.perfScenarios?.stopDragLatency() ?? []);
  expect(times.length, 'movements that were timed').toBeGreaterThan(DRAGS);
  return times;
}

test('bench measure-drag: input latency of a measuring drag, mouse and touch @exit:M01-X06', async ({
  launch,
}) => {
  test.setTimeout(LAUNCHES * 120_000);
  const drags = [];
  for (let run = 0; run < LAUNCHES; run += 1) {
    const shell = await launch();
    const { page } = shell;
    await resize(shell);
    await openPack(shell, PACK);
    const { from, to } = await ends(page);
    // The key of the distance tool.
    await page.keyboard.press('KeyD');
    const mouseMs = await latency(page, async () => {
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      for (let step = 1; step <= PACE.steps; step += 1) {
        const share = step / PACE.steps;
        await page.mouse.move(from.x + (to.x - from.x) * share, from.y + (to.y - from.y) * share);
        await page.waitForTimeout(PACE.stepMs);
      }
      await page.mouse.up();
    });
    const touch = await createTouch(page);
    const touchMs = await latency(page, () => touch.drag(from, to, PACE));
    drags.push({ mouseMs, touchMs });
    await forgetPack(page);
    await shell.quit();
  }
  handOver({ drags });
});

/** The twelve runs of R-1000 in one launch. */
function r1000Runs(request: R1000Request): R1000Run[] {
  return (['geojson', 'instanced'] as const).flatMap((path) =>
    (['static', 'scripted'] as const).flatMap((camera) =>
      ([1, 10, 60] as const).map((ticksPerSecond) => ({
        ...request,
        path,
        camera,
        ticksPerSecond,
        durationMs: STILL_MS,
      })),
    ),
  );
}

test('bench r1000: 1,000 moving points on both paths, still and on the path @exit:M01-X07', async ({
  launch,
}) => {
  test.setTimeout(R1000_LAUNCHES * 900_000);
  const { frame, latDeg, lonDeg } = packOf(PACK);
  const request = { frame, anchor: { latDeg, lonDeg } };
  const launches = [];
  let size = SIZE;
  for (let launched = 0; launched < R1000_LAUNCHES; launched += 1) {
    const shell = await launch();
    const { page } = shell;
    await resize(shell);
    await openPack(shell, PACK);
    size = await sizeOf(page);
    const runs: (R1000Run & R1000Figures)[] = [];
    for (const run of r1000Runs(request)) {
      const figures = await page.evaluate((asked) => window.perfScenarios?.playR1000(asked), run);
      if (figures === undefined) throw new Error('bench: the page lost its scenarios');
      expect(figures.publishes, 'ticks published in the run').toBeGreaterThan(0);
      runs.push({ ...run, ...figures });
    }
    launches.push(runs);
    await forgetPack(page);
    await shell.quit();
  }
  handOver({ launches, size });
});
