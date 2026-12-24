/**
 * The navigate journey (M1 plan 8 and 10.5): the map of a terrain pack is panned, zoomed, turned and
 * tilted by mouse or by two fingers, and by its own buttons, and the help lists the shortcuts. Its
 * keys are in `map-input`.
 *
 * @remarks
 * The view's centre and zoom are read from the map region, the turn from the compass needle and the
 * tilt from the name of the tilt button.
 */
import { expectAccessible } from '../fixtures/accessibility.ts';
import { expect, test } from '../fixtures/app.ts';
import { openPack } from '../fixtures/pack.ts';
import type { Point } from '../fixtures/touch.ts';
import { view } from '../fixtures/view.ts';

test('navigate: the map pans, zooms, turns and tilts, and returns north up @journey @touch', async ({
  launch,
  input,
}) => {
  const shell = await launch();
  const { page, press } = shell;
  const map = await openPack(shell);
  const box = await map.boundingBox();
  if (box === null) throw new Error('e2e: the map has no box');
  const at = (dx: number, dy: number): Point => ({
    x: box.x + box.width / 2 + dx,
    y: box.y + box.height / 2 + dy,
  });
  const compass = page.getByRole('button', { name: 'Reset north' });
  const tilt = page.getByRole('button', { name: /^Tilt/ });
  /** Degrees that the needle is turned by, either way; 0 is north up. */
  const turned = async (): Promise<number> => {
    const transform = await compass.locator('path').getAttribute('transform');
    return Math.abs(Number(/rotate\((-?[\d.]+)/.exec(transform ?? '')?.[1] ?? 0));
  };
  const zoom = async (): Promise<number> => (await view(map)).zoomMilli;
  // Each change of the view is eased: it is looked at often, so that no step waits after its end.
  const soon = (read: () => Promise<number>) => expect.poll(read, { intervals: [100] });

  /** The view that a pack opens with: all of it. */
  const opened = await view(map);

  await test.step('a drag pans', async () => {
    const { lonE7 } = await view(map);
    await shell.drag(at(-100, 150), at(100, 150));
    await soon(async () => (await view(map)).lonE7).toBeLessThan(lonE7);
  });

  await test.step('a pinch or the wheel zooms, and so does a button', async () => {
    let before = await zoom();
    if (input === 'touch') await shell.touch().pinch(at(0, 0), 120, 300);
    else {
      await page.mouse.move(at(0, 0).x, at(0, 0).y);
      await page.mouse.wheel(0, -300);
    }
    await soon(zoom).toBeGreaterThan(before);
    before = await zoom();
    await press(page.getByRole('button', { name: 'Zoom out' }));
    await soon(zoom).toBeLessThan(before);
  });

  await test.step('from far out and away, the whole map comes back by its button and by its key', async () => {
    const whole = page.getByRole('button', { name: 'Whole map (F)' });
    const lost = async (): Promise<void> => {
      for (let i = 0; i < 3; i += 1) {
        const before = await zoom();
        await press(page.getByRole('button', { name: 'Zoom out' }));
        await soon(zoom).toBeLessThan(before);
      }
      const { lonE7 } = await view(map);
      await shell.drag(at(-150, 150), at(150, 150));
      await soon(async () => (await view(map)).lonE7).toBeLessThan(lonE7);
    };
    for (const back of [() => press(whole), () => page.keyboard.press('KeyF')]) {
      await lost();
      await back();
      await soon(zoom).toBe(opened.zoomMilli);
      const { lonE7, latE7 } = await view(map);
      expect(Math.abs(lonE7 - opened.lonE7)).toBeLessThan(100);
      expect(Math.abs(latE7 - opened.latE7)).toBeLessThan(100);
    }
  });

  await test.step('a twist or a right drag turns the map, and the compass resets north', async () => {
    if (input === 'touch') {
      // Two fingers that go a sixth of a turn round the middle.
      await shell.touch().twoFingers((share) => {
        const angle = (share * Math.PI) / 3;
        const [dx, dy] = [120 * Math.cos(angle), 120 * Math.sin(angle)];
        return [at(-dx, -dy), at(dx, dy)];
      });
    } else {
      await page.mouse.move(at(-150, -150).x, at(-150, -150).y);
      await page.mouse.down({ button: 'right' });
      await page.mouse.move(at(150, -150).x, at(150, -150).y, { steps: 10 });
      await page.mouse.up({ button: 'right' });
    }
    await soon(turned).toBeGreaterThan(10);
    await press(compass);
    await soon(turned).toBe(0);
  });

  await test.step('the tilt button goes through its three tilts', async () => {
    for (const degrees of [45, 60, 0]) {
      await press(tilt);
      await expect(tilt).toHaveAccessibleName(`Tilt ${String(degrees)}°`);
    }
  });

  await test.step('two fingers dragged up, or Ctrl and a drag, tilt the map', async () => {
    if (input === 'touch') {
      await shell.touch().twoFingers((share) => {
        const dy = 100 - 160 * share;
        return [at(-80, dy), at(80, dy)];
      });
    } else {
      await page.keyboard.down('Control');
      await page.mouse.move(at(0, 100).x, at(0, 100).y);
      await page.mouse.down();
      await page.mouse.move(at(0, -60).x, at(0, -60).y, { steps: 10 });
      await page.mouse.up();
      await page.keyboard.up('Control');
    }
    await expect(tilt).toHaveAccessibleName(/^Tilt [1-9]\d*°$/);
    await expectAccessible(page);
  });

  await test.step('the help lists the shortcuts, by its button and by F1, and keeps the keys to itself', async () => {
    const help = page.getByRole('dialog', { name: 'Shortcuts' });
    await press(page.getByRole('button', { name: 'Shortcuts (F1)' }));
    await expect(help.getByText('Whole map')).toBeVisible();
    await expectAccessible(page);
    const { zoomMilli } = await view(map);
    await page.keyboard.press('KeyF');
    await page.keyboard.press('Escape');
    await expect(help).toBeHidden();
    expect(await zoom()).toBe(zoomMilli);
    await page.keyboard.press('F1');
    await expect(help).toBeVisible();
    await press(help.getByRole('button', { name: 'Close' }));
    await expect(help).toBeHidden();
  });

  expect(await shell.problems()).toEqual({ violations: [], blocked: [], errors: [] });
  await shell.quit();
});
