/**
 * The startup journey (M0 plan 10.5): the shell and graphics steps.
 *
 * @remarks
 * Later tasks add their steps to this file: the performance overlay toggles by key and by switch and
 * its setting is seen after a restart (the overlay's task).
 */
import type { Bridge } from '../../src/preload/bridge.ts';
import { expectAccessible } from '../fixtures/accessibility.ts';
import { expect, SOFTWARE_GL, test } from '../fixtures/app.ts';

const NOTHING = { violations: [], blocked: [], errors: [] };
const SETTING = 'dev.overlay.visible';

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
      await expect(page.getByRole('status')).toContainText('without graphics acceleration');
    }

    // Cross-origin isolation in the window and in a worker: MapLibre's own, reached by the protocol.
    expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);
    await expect.poll(() => page.workers().length).toBeGreaterThan(0);
    for (const worker of page.workers()) {
      expect(await worker.evaluate(() => crossOriginIsolated)).toBe(true);
    }

    // The bundled interface font is the one that draws: the policy and the protocol let it load.
    expect(
      await page.evaluate(() =>
        document.fonts.load('400 13px Inter').then((faces) => faces.map((face) => face.status)),
      ),
    ).toEqual(['loaded']);

    await expect.poll(shell.output).toMatch(/^READY \d+\r?$/m);
    await expectAccessible(page);
    expect(await shell.problems()).toEqual(NOTHING);

    expect(await page.evaluate(readSetting)).toEqual({ ok: true, value: { value: false } });
    const stored = await page.evaluate(
      (key) =>
        // SAFETY: as above.
        (window as unknown as { bridge: Bridge }).bridge.settings.set(key, true),
      SETTING,
    );
    expect(stored).toEqual({ ok: true, value: {} });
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
    await expect(shell.page.locator('html')).toHaveAttribute('lang', 'el');
    expect(await shell.problems()).toEqual(NOTHING);
    await shell.quit();
  });
});
