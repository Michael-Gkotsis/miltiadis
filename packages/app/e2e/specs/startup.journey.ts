/**
 * The startup journey (M0 plan 10.5): the shell and graphics steps, and the performance overlay,
 * which toggles by key and by the dialog's switch and is still shown after a restart; and the guide,
 * which opens beside the map and over the whole window and starts a tool.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DiagnosticRecord } from '@miltiadis/domain';
import type { Bridge } from '../../src/preload/bridge.ts';
import { expectAccessible } from '../fixtures/accessibility.ts';
import { expect, SOFTWARE_GL, test } from '../fixtures/app.ts';
import { toolChip } from '../fixtures/bar.ts';

const NOTHING = { violations: [], blocked: [], errors: [] };

/** Every line of the diagnostics log under `userData`, each held to the schema of a record. */
const logged = (userData: string): DiagnosticRecord[] => {
  const folder = join(userData, 'diagnostics');
  return readdirSync(folder).flatMap((name) =>
    readFileSync(join(folder, name), 'utf8')
      .split('\n')
      .filter((line) => line !== '')
      .map((line) => DiagnosticRecord.parse(JSON.parse(line))),
  );
};

const readSetting = (): Promise<unknown> =>
  // SAFETY: the preload puts the bridge on every page of the application.
  (window as unknown as { bridge: Bridge }).bridge.settings.get('dev.overlay.visible');

test('startup: the shell starts, says what the machine can draw and keeps a setting @journey', async ({
  launch,
}) => {
  // Chromium has no fallback to software WebGL on Linux, so only a machine without graphics hardware
  // and without the switch shows the message.
  if (process.platform === 'linux' && SOFTWARE_GL) {
    await test.step('without the software-GL switch: the blocking message', async () => {
      const shell = await launch({ softwareGl: false });
      const { page } = shell;
      await expect(page.getByRole('alert')).toContainText('The map cannot start on this computer');
      await expect(page.locator('canvas')).toHaveCount(0);
      await expectAccessible(page);
      expect(await shell.problems()).toEqual(NOTHING);

      // The save dialog is the system's, which a test cannot press: its answer is put in its place in
      // main, which only an end-to-end package lets Playwright reach.
      const target = join(shell.userData, '..', 'diagnostics.zip');
      await shell.app.evaluate(({ dialog }, filePath) => {
        dialog.showSaveDialog = () => Promise.resolve({ canceled: false, filePath });
      }, target);
      await page.getByRole('button', { name: 'Export diagnostics' }).click();
      await expect
        .poll(() => existsSync(target) && readFileSync(target).includes('app-1.jsonl'))
        .toBe(true);
      expect(await shell.problems()).toEqual(NOTHING);
      await shell.quit();
    });
  }

  await test.step('the window opens with one drawn map', async () => {
    const shell = await launch();
    const { page } = shell;
    const map = page.getByRole('application', { name: 'Map' });
    await expect(map).toHaveAttribute('data-zoom-milli', /^\d+$/);
    // One canvas in the whole page: nothing has made a second map.
    await expect(page.locator('canvas')).toHaveCount(1);
    const size = await map.locator('canvas').boundingBox();
    expect(size?.width).toBeGreaterThan(0);
    expect(size?.height).toBeGreaterThan(0);
    if (SOFTWARE_GL) {
      const notices = page.getByRole('status');
      await expect(notices.filter({ hasText: 'without graphics acceleration' })).toBeVisible();
    }

    // Cross-origin isolation in the window and in a worker: MapLibre's own, reached by the protocol.
    expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);
    await expect.poll(() => page.workers().length).toBeGreaterThan(0);
    // A probe worker may end before it answers; every worker that is still there must say yes.
    const isolated = await Promise.all(
      page.workers().map((worker) =>
        worker
          .evaluate(() => crossOriginIsolated)
          .catch((error: unknown) => {
            if (page.workers().includes(worker)) throw error;
            return 'ended';
          }),
      ),
    );
    expect(isolated).toContain(true);
    expect(isolated).not.toContain(false);

    // The bundled interface font is the one that draws: the policy and the protocol let it load.
    expect(
      await page.evaluate(() =>
        document.fonts.load('400 13px Inter').then((faces) => faces.map((face) => face.status)),
      ),
    ).toEqual(['loaded']);

    await expect.poll(shell.output).toMatch(/^READY \d+\r?$/m);
    await expectAccessible(page);
    expect(await shell.problems()).toEqual(NOTHING);

    const overlay = page.getByRole('region', { name: 'Performance overlay' });
    await test.step('Ctrl+Alt+P shows the overlay with its figures, and its button hides it', async () => {
      await expect(overlay).toHaveCount(0);
      await page.keyboard.press('Control+Alt+KeyP');
      await expect(overlay).toContainText('self-test pass');
      // The WebGPU probe of this start has answered: its row ends in one of the two states.
      await expect(overlay).toContainText(/WebGPU.*(available|off)Kernels/);
      // No terrain pack has been opened.
      await expect(overlay).toContainText('Pack open to full frame—');
      // A movement of the map reaches the figures through the frame ring.
      await map.locator('canvas').focus();
      await page.keyboard.press('ArrowRight');
      await expect(overlay).toContainText(/\d+\.\d \/ \d+\.\d \/ \d+\.\d ms/);
      await shell.press(overlay.getByRole('button', { name: 'Hide performance overlay' }));
      await expect(overlay).toHaveCount(0);
    });

    await test.step('the switch in the dialog shows it beside the dialog', async () => {
      const dialog = page.getByRole('dialog', { name: 'About and diagnostics' });
      await shell.press(page.getByRole('button', { name: /About and diagnostics/ }));
      const toggle = dialog.getByRole('switch', { name: 'Performance overlay' });
      await expect(toggle).not.toBeChecked();
      await shell.press(dialog.getByText('Also Ctrl+Alt+P'));
      await expect(overlay).toBeVisible();
      await expectAccessible(page);
      // The key writes the same setting, which the switch follows.
      await page.keyboard.press('Control+Alt+KeyP');
      await expect(toggle).not.toBeChecked();
      await page.keyboard.press('Control+Alt+KeyP');
      await expect(toggle).toBeChecked();
      // A press on the overlay is not a press outside the dialog.
      await shell.press(overlay.getByText('Map frames drawn'));
      await shell.press(dialog.getByRole('button', { name: 'Close' }));
      await expect(dialog).toBeHidden();
      await expect(overlay).toBeVisible();
    });

    await test.step('the guide opens beside the map, finds a word and goes over the whole window', async () => {
      // The overlay stands where the guide does; the key shows it again at the end.
      await page.keyboard.press('Control+Alt+KeyP');
      await expect(overlay).toHaveCount(0);
      const button = page.getByRole('button', { name: 'Guide', exact: true });
      await shell.press(button);
      const beside = page.getByRole('complementary');
      await shell.press(beside.getByRole('button', { name: 'The first ten minutes' }));
      await shell.press(beside.getByRole('button', { name: 'Measure a way', exact: true }));
      // The words of the button and of its key are the application's own.
      await expect(beside).toContainText('Press D, or open Measure at the top and press Distance.');
      await expectAccessible(page);
      // The button in the chapter puts the tool in the hand, and the guide stays.
      await shell.press(beside.getByRole('button', { name: /Start this tool/ }));
      await expect(toolChip(page, 'Distance')).toHaveAttribute('aria-pressed', 'true');
      // The row that was pressed is gone; Esc still belongs to the guide, which goes on where it was.
      await shell.press(beside.getByRole('button', { name: /Contents$/ }));
      await shell.press(beside.getByRole('button', { name: 'What a pack is, and what it needs' }));
      await page.keyboard.press('Escape');
      await expect(beside).toHaveCount(0);
      await shell.press(button);
      await shell.press(beside.getByRole('button', { name: 'Make a pack', exact: true }));
      await shell.press(beside.getByRole('button', { name: 'New pack from files…' }));
      const files = page.getByRole('dialog', { name: 'New pack from files' });
      const ask = files.getByRole('button', { name: 'What files can I use?' });
      await shell.press(ask);
      const over = page.getByRole('dialog', { name: 'Guide' });
      await expect(over.getByRole('heading', { name: 'Files and formats' })).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(over).toHaveCount(0);
      // The window under it is there again, with the focus where it was.
      await expect(ask).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(files).toHaveCount(0);
      // Beside the map the guide is still where it was.
      await expect(beside.getByRole('heading', { name: 'Make a pack' })).toBeVisible();
      await shell.press(beside.getByRole('button', { name: 'Open over the whole window' }));
      const whole = page.getByRole('dialog', { name: 'Guide' });
      await whole.getByRole('textbox', { name: 'Search the guide' }).fill('drone overlap');
      await shell.press(whole.getByRole('button', { name: /^Fly the survey/ }));
      await expect(whole.getByRole('heading', { name: 'Fly the survey' })).toBeInViewport();
      await expectAccessible(page);
      // A tool that is started here has the map in sight, and the keys at once.
      await whole.getByRole('textbox', { name: 'Search the guide' }).fill('');
      await shell.press(whole.getByRole('button', { name: 'Measure on the map' }));
      await shell.press(whole.getByRole('button', { name: /^Start this tool: Area/ }).first());
      await expect(whole).toHaveCount(0);
      await expect(page.locator('canvas:focus')).toHaveCount(1);
      await shell.press(beside.getByRole('button', { name: 'Open over the whole window' }));
      await shell.press(whole.getByRole('button', { name: 'Close the guide' }));
      await expect(whole).toHaveCount(0);
      await expect(button).toHaveAttribute('aria-pressed', 'false');
      await expect(button).toBeFocused();
      await page.keyboard.press('Control+Alt+KeyP');
      await expect(overlay).toBeVisible();
    });
    expect(await shell.problems()).toEqual(NOTHING);
    expect(await page.evaluate(readSetting)).toEqual({ ok: true, value: { value: true } });

    // The document's language follows the setting, at once and, below, from the start.
    await page.evaluate(() =>
      // SAFETY: as above.
      (window as unknown as { bridge: Bridge }).bridge.settings.set('ui.locale', 'el'),
    );
    await expect(page.locator('html')).toHaveAttribute('lang', 'el');
    await shell.quit();
  });

  await test.step('after a restart the setting is still there', async () => {
    const shell = await launch();
    expect(await shell.page.evaluate(readSetting)).toEqual({ ok: true, value: { value: true } });
    await expect(shell.page.getByRole('region', { name: 'Ένδειξη επιδόσεων' })).toBeVisible();
    await expect(shell.page.locator('html')).toHaveAttribute('lang', 'el');
    expect(await shell.problems()).toEqual(NOTHING);
    await shell.quit();

    // What all the launches left in the log: whole records, the life of a start, nothing amiss.
    const records = logged(shell.userData);
    expect(records.map((record) => record.event)).toEqual(
      expect.arrayContaining([
        'app.start',
        'storage.opened',
        'window.created',
        'graphics.checked',
        'gpu.probed',
        'app.ready',
        'app.exit',
      ]),
    );
    expect(records.filter((record) => record.level !== 'info')).toEqual([]);
  });
});
