/**
 * Spike S-15: the map in CI without a graphics processor (M0 plan 10.4).
 *
 * @remarks
 * Criterion: with `--enable-unsafe-swiftshader`, added by the launcher only, the canvas renders and
 * the graphics class is `software`; without it the blocking message appears. A machine that draws
 * with a graphics processor cannot show either half, and the spike says `not-run` there.
 * Windows has a software adapter of its own (Microsoft Basic Render Driver), so a Windows machine
 * without a graphics processor never lacks WebGL2: there the map must draw, as `software`, without
 * the switch too. Linux shows the blocking message.
 * Runs on the packaged end-to-end flavour (`pnpm spike S-15`, after `pnpm package:e2e`).
 */
import type { Page } from '@playwright/test';
import { e2eExecutable } from '../../fixtures/artefact.ts';
import { test, type Shell } from '../../fixtures/app.ts';
import { recordSpike } from '../../fixtures/spike.ts';

/** The adapter's name of the context that the window can get, or `none`. */
const renderer = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (gl === null) return 'none';
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(info === null ? gl.RENDERER : info.UNMASKED_RENDERER_WEBGL));
  });

/** What the shell shows: the class it took the machine for, and whether a map is drawn. */
async function shown(shell: Shell) {
  const { page } = shell;
  const isBlocked = await page
    .getByRole('alert')
    .filter({ hasText: 'The map cannot start' })
    .isVisible();
  const isWarned = await page
    .getByRole('status')
    .filter({ hasText: 'without graphics acceleration' })
    .isVisible();
  // The launch has waited for the map's first frame or for the message.
  const isDrawn = await page.locator('[data-zoom-milli] canvas').isVisible();
  const graphicsClass = isBlocked ? 'none' : isWarned ? 'software' : 'hardware';
  return { graphicsClass, isDrawn, renderer: await renderer(page) };
}

test('S-15: the map draws in software with the switch and not without it @exit:M00-7', async ({
  launch,
}) => {
  const executable = e2eExecutable();
  await recordSpike(async (seen) => {
    const look = async (softwareGl: boolean) => {
      const shell = await launch({ executable, softwareGl, input: 'mouse' });
      await seen(shell.app);
      const found = await shown(shell);
      await shell.quit();
      return found;
    };
    const withSwitch = await look(true);
    const without = await look(false);
    const measured = {
      withSwitchClass: withSwitch.graphicsClass,
      withSwitchMapDrawn: withSwitch.isDrawn,
      withSwitchRenderer: withSwitch.renderer,
      withoutSwitchClass: without.graphicsClass,
      withoutSwitchMapDrawn: without.isDrawn,
      withoutSwitchRenderer: without.renderer,
    };
    if (withSwitch.graphicsClass === 'hardware' || without.graphicsClass === 'hardware') {
      return {
        outcome: 'not-run',
        measured,
        note: 'This machine draws with a graphics processor, so the criterion cannot be tried on it: run on a machine without one.',
      };
    }
    const byWindows = process.platform === 'win32' && without.renderer.includes('Basic Render');
    const holds =
      withSwitch.graphicsClass === 'software' &&
      withSwitch.isDrawn &&
      (byWindows
        ? without.graphicsClass === 'software' && without.isDrawn
        : without.graphicsClass === 'none');
    return {
      outcome: holds ? 'pass' : 'fail',
      measured,
      note: holds
        ? byWindows
          ? "the map draws in software with the switch, and without it on Windows' own software adapter; no fallback needed"
          : 'the map draws in software with the switch; without it the blocking message appears; no fallback needed'
        : 'the criterion does not hold on this machine; see the measured classes and renderers',
    };
  });
});
