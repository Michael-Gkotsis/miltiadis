/**
 * The navigate journey (M1 plan 8 and 10.5): the map of a terrain pack is panned, zoomed, turned and
 * tilted by mouse or by two fingers, and by its own buttons, and the help lists the shortcuts. Its
 * keys are in `map-input`.
 *
 * @remarks
 * The view's centre and zoom are read from the map region, the turn from the compass needle and the
 * tilt from the name of the tilt button in the card View.
 */
import { expectAccessible } from '../fixtures/accessibility.ts';
import { expect, test } from '../fixtures/app.ts';
import { closeCard, openCard, pressInCard, toolChip } from '../fixtures/bar.ts';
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
    for (const back of [
      () => pressInCard(shell, 'View', 'Whole map (F)'),
      () => page.keyboard.press('KeyF'),
    ]) {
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
    // The card stays open, for the next press.
    const tilt = (await openCard(shell, 'View')).getByRole('button', { name: /^Tilt/ });
    for (const degrees of [45, 60, 0]) {
      await press(tilt);
      await expect(tilt).toHaveAccessibleName(`Tilt ${String(degrees)}° (Shift + T)`);
    }
    await closeCard(shell);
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
    const card = await openCard(shell, 'View');
    await expect(card.getByRole('button', { name: /^Tilt [1-9]\d*° / })).toBeVisible();
    await expectAccessible(page);
    await closeCard(shell);
  });

  await test.step('the help lists the shortcuts, by its button and by its key, and keeps the keys to itself', async () => {
    const help = page.getByRole('dialog', { name: 'Shortcuts' });
    await pressInCard(shell, 'Project', /^Shortcuts/);
    await expect(help.getByText('Whole map')).toBeVisible();
    await expectAccessible(page);
    const { zoomMilli } = await view(map);
    await page.keyboard.press('KeyF');
    await page.keyboard.press('Escape');
    await expect(help).toBeHidden();
    expect(await zoom()).toBe(zoomMilli);
    // `F1` is the guide's, beside the map, and closes it again.
    const guide = page.getByRole('button', { name: 'Guide', exact: true });
    for (const isOpen of ['true', 'false']) {
      await page.keyboard.press('F1');
      await expect(guide).toHaveAttribute('aria-pressed', isOpen);
    }
    await page.keyboard.press('?');
    await expect(help).toBeVisible();
    // A key of the planner's own: `Esc` only gives up asking, and a key that is taken can be swapped.
    const own = (name: string) => help.getByRole('button', { name: `${name} Change the key` });
    await press(own('Whole map: F.'));
    await page.keyboard.press('Escape');
    await expect(help).toBeVisible();
    await press(own('Whole map: F.'));
    await page.keyboard.press('KeyD');
    await expect(help.getByText('D is taken by Distance.')).toBeVisible();
    await expectAccessible(page);
    await press(help.getByRole('button', { name: 'Swap' }));
    await expect(own('Distance: F.')).toBeVisible();
    // The button that was pressed is gone: the keyboard goes on in the same row.
    await expect(own('Whole map: D.')).toBeFocused();
    await press(help.getByRole('button', { name: 'Close' }));
    await expect(help).toBeHidden();
    const looks = await openCard(shell, 'View');
    await expect(looks.getByRole('button', { name: 'Whole map (D)' })).toBeVisible();
    await closeCard(shell);
    await page.keyboard.press('?');
    await press(help.getByRole('button', { name: 'Put all keys back' }));
    await expect(own('Distance: D.')).toBeVisible();
    await press(help.getByRole('button', { name: 'Close' }));
  });

  await test.step('the search box does a command and goes to a place, and a key says what it did', async () => {
    const box = page.getByRole('dialog', { name: 'Find a command, a place or a position' });
    // Typed without a pause: a letter that came before the box would choose a tool.
    await page.keyboard.press('Control+k');
    await page.keyboard.type('dist');
    await expect(box.getByRole('button', { name: 'Distance' })).toBeVisible();
    await expectAccessible(page);
    await page.keyboard.press('Enter');
    await expect(box).toBeHidden();
    const distance = toolChip(page, 'Distance');
    await expect(distance).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('KeyV');

    const before = await view(map);
    await page.keyboard.press('Control+f');
    await page.keyboard.type('hypothetical');
    await expect(box.getByRole('button', { name: 'Hypothetical Peak' })).toBeVisible();
    await page.keyboard.press('Enter');
    await soon(async () => (await view(map)).latE7).toBeGreaterThan(before.latE7);

    for (const state of ['off', 'on']) {
      await page.keyboard.press('Shift+C');
      await expect(page.locator('[data-said]')).toHaveText(`Contours: ${state}`);
    }
  });

  await test.step('a held key borrows a tool, and Space with a drag moves the map with a tool in hand', async () => {
    if (input === 'touch') return;
    const isOn = ['aria-pressed', 'true'] as const;
    await page.keyboard.press('KeyF');
    await page.keyboard.press('KeyW');
    await expect(toolChip(page, 'Line of sight')).toHaveAttribute(...isOn);
    await page.keyboard.down('KeyD');
    await expect(toolChip(page, 'Distance')).toHaveAttribute(...isOn);
    await shell.drag(at(-100, 0), at(0, 80));
    await page.keyboard.up('KeyD');
    await expect(toolChip(page, 'Line of sight')).toHaveAttribute(...isOn);
    await page.keyboard.press('KeyV');
    await expect(toolChip(page, 'Line of sight')).toHaveAttribute('aria-pressed', 'false');
    // Select has the pointer again, though a terrain tool had it before: a drag moves the map.
    const first = await view(map);
    await shell.drag(at(-150, 150), at(-50, 150));
    await soon(async () => (await view(map)).lonE7).toBeLessThan(first.lonE7);

    await page.keyboard.press('KeyA');
    // A press on a button beside the map leaves `Space` to the map.
    await pressInCard(shell, 'Project', /^Shortcuts/);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Shortcuts' })).toBeHidden();
    const { lonE7 } = await view(map);
    await page.keyboard.down('Space');
    await shell.drag(at(-150, 150), at(-50, 150));
    await page.keyboard.up('Space');
    await soon(async () => (await view(map)).lonE7).toBeLessThan(lonE7);
    await page.keyboard.press('Escape');

    // Typed fast, the key is still down at the first point: the tool and the point stay.
    await page.keyboard.press('KeyV');
    await page.keyboard.down('KeyD');
    await page.mouse.click(at(-60, 100).x, at(-60, 100).y);
    await page.keyboard.up('KeyD');
    await expect(toolChip(page, 'Distance')).toHaveAttribute(...isOn);
    await page.mouse.click(at(60, 100).x, at(60, 100).y);
    await page.keyboard.press('Enter');
    // Two distances and no area: `Space` with a drag drew nothing.
    await expect(page.getByRole('listitem').getByText(/^Distance \d$/)).toHaveCount(2);
    await expect(page.getByRole('listitem').getByText(/^Area \d$/)).toHaveCount(0);
  });

  expect(await shell.problems()).toEqual({ violations: [], blocked: [], errors: [] });
  await shell.quit();
});
