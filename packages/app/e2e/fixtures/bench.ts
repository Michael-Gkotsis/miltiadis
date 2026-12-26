/**
 * What the bench specs share: opening their pack in a window of one size with the scenarios loaded, and
 * handing the raw figures to `pnpm bench` in the JSON file that `MILTIADIS_BENCH_OUT` names.
 *
 * @remarks
 * Owns: the pack of a bench, the size of its window, and writing that file.
 * Does not own: the scenarios in the page (`src/renderer/app/perf-scenarios/`), the figures (the specs) or
 * what is made of them (`@miltiadis/tools`, `src/bench/`).
 * Runs in: Node 24 (Playwright's runner).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { setTimeout } from 'node:timers/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import type { Bridge } from '../../src/preload/bridge.ts';
// The declaration of `window.perfScenarios` comes with the contract.
import type { R1000Request } from '../../src/renderer/app/perf-scenarios/api.ts';
import { expect, type Shell } from './app.ts';
import { showPanel } from './pack.ts';

export const FIXTURE = fileURLToPath(new URL('./packs/fixture-tiny.tpack', import.meta.url));
export const PACK = process.env['MILTIADIS_BENCH_PACK'] ?? FIXTURE;
/** The content of the window in every run that is timed, so that every machine draws the same. */
export const SIZE = { width: 1440, height: 900 };

/** What a bench needs of a pack's manifest. */
export function packOf(folder: string) {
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
export async function choose(shell: Shell, folder: string): Promise<void> {
  await shell.app.evaluate(({ dialog }, chosen) => {
    dialog.showOpenDialog = () => Promise.resolve({ canceled: false, filePaths: [chosen] });
  }, folder);
}

/** Loads the scenarios beside the application, as nothing of it does. */
export async function loadScenarios(page: Page): Promise<void> {
  await page.addScriptTag({ url: 'app://bundle/assets/perf-scenarios.js', type: 'module' });
  await page.waitForFunction(() => window.perfScenarios !== undefined);
}

/** Far beyond the time of any pack; it only ends a wait that has no end. */
const OPEN_LIMIT_MS = 120_000;

/** Presses what opens a pack and answers the milliseconds to its first complete frame. */
export async function timedOpen(shell: Shell, button: string): Promise<number> {
  const { page } = shell;
  await page.evaluate(() => window.perfScenarios?.watchPackOpen());
  await shell.press(page.getByRole('button', { name: button, exact: true }));
  const opened = page.evaluate(() => window.perfScenarios?.packOpenMs());
  // A pack that is refused, as a copy of the open one is, never gives a time.
  const late = new AbortController();
  const ms = await Promise.race([
    opened,
    setTimeout(OPEN_LIMIT_MS, null, { signal: late.signal }).then(() => {
      throw new Error('bench: the pack was not opened; the picture shows why');
    }),
  ]).finally(() => {
    late.abort();
  });
  await expect(page.getByRole('dialog')).toBeHidden();
  if (ms === undefined) throw new Error('bench: the page lost its scenarios');
  return ms;
}

export const untilQuiet = (page: Page, quietMs: number): Promise<boolean | undefined> =>
  page.evaluate((quiet) => window.perfScenarios?.untilQuiet(quiet, 60_000), quietMs);

/** Opens the pack of `folder` from its folder and waits until it is drawn and the map rests. */
export async function openPack(shell: Shell, folder: string): Promise<void> {
  await loadScenarios(shell.page);
  await choose(shell, folder);
  await showPanel(shell, 'Pack');
  await shell.press(shell.page.getByRole('button', { name: 'Open terrain pack…' }));
  await timedOpen(shell, 'Open folder…');
  await untilQuiet(shell.page, 1000);
}

export async function resize(shell: Shell): Promise<void> {
  await shell.app.evaluate(({ BrowserWindow }, { width, height }) => {
    BrowserWindow.getAllWindows()[0]?.setContentSize(width, height);
  }, SIZE);
}

export const sizeOf = (page: Page) =>
  page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }));

/** So that the next launch with this profile starts with no pack on its map. */
export async function forgetPack(page: Page): Promise<void> {
  await page.evaluate(() =>
    // SAFETY: the preload puts the bridge on every page of the application.
    (window as unknown as { bridge: Bridge }).bridge.settings.set('library.lastPack', null),
  );
}

export function handOver(result: object): void {
  const file = process.env['MILTIADIS_BENCH_OUT'];
  if (file === undefined) throw new Error('bench: run it with `pnpm bench`');
  writeFileSync(file, JSON.stringify(result));
}
