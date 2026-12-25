/**
 * The terrain journey (M2 plan 10.5): a planner turns the slopes on, asks whether one place is seen from
 * another, reads the heights between them, and sees what is visible from a place, by pointer, by finger and
 * by keys alone; then the same with the plain version of the kernels.
 *
 * @remarks
 * The places are the fixture's landmarks; the shares of what can be seen are held by the tests of the
 * terrain service, so here they only have to add up and to change with the place.
 */
import type { Bridge } from '../../src/preload/bridge.ts';
import { expectAccessible } from '../fixtures/accessibility.ts';
import { expect, test } from '../fixtures/app.ts';
import { drawn, LANDMARKS, openPack, pointOf } from '../fixtures/pack.ts';

/** Longer than the time after which Chromium takes a press for a long one. */
const LONG_PRESS_HELD_MS = 600;

test('slopes, a sight line, its heights and what can be seen from a place @journey', async ({
  launch,
  input,
}) => {
  const shell = await launch();
  const { page, press, pressAt } = shell;
  const map = await openPack(shell);
  const tool = (name: string) => page.getByRole('button', { name: new RegExp(`^${name} \\(`) });
  const card = (name: string) => page.getByRole('region', { name, exact: true });
  const place = (name: string) => page.getByRole('button', { name, exact: true });
  const sight = card('Line of sight');
  const profile = card('Elevation profile');
  const viewshed = card('Viewshed');
  const seen = async (): Promise<string> =>
    /Visible\s*([\d.]+) %/.exec(await viewshed.innerText())?.[1] ?? '';
  await expect(tool('Viewshed')).toBeEnabled();

  await test.step('slopes are drawn, with their legend', async () => {
    const plain = await drawn(() => map.screenshot());
    await page.getByRole('switch', { name: 'Slope' }).click({ force: true });
    await expect(page.getByRole('list', { name: 'Classes of slope' })).toContainText('13–24°');
    await expect
      .poll(async () => (await drawn(() => map.screenshot())).equals(plain), { timeout: 10_000 })
      .toBe(false);
    await page.getByRole('switch', { name: 'Slope' }).click({ force: true });
  });

  const [alpha, gamma] = await Promise.all([
    pointOf(map, LANDMARKS.alpha),
    pointOf(map, LANDMARKS.gamma),
  ]);
  // On the slope north of it: the cards cover the south-east of the map.
  const aside = { x: alpha.x - 20, y: alpha.y - 90 };

  await test.step('a key takes the tool up, also after a switch was used', async () => {
    await page.keyboard.press('l');
    await expect(sight).toContainText('Click the first place');
    await pressAt(gamma);
    await pressAt(alpha);
    await expect(sight).toContainText('B is hidden from A');
    await expect(sight).toContainText(/a height of [\d.]+ m would be seen/);
    await expect(sight).toContainText('Heights: Synthetic surface. Error up to 0.1 m.');
    await expectAccessible(page);
  });

  await test.step('a tap on an end and a tap on its new place move it', async () => {
    await expect(sight).toContainText('2102 m · heights every 2 m');
    await pressAt(alpha);
    await expect(sight).toContainText('Click the new place of B.');
    await pressAt(aside);
    await expect(sight).not.toContainText('2102 m · heights');
    await expect(sight).not.toContainText('Click the new place');
    // From high above, nothing is in the way.
    await sight.getByRole('textbox', { name: 'Eye height, m' }).fill('500');
    await expect(sight).toContainText('B is seen from A');
  });

  await test.step('a line is kept with names of its own, closed, and opened by a tap on it', async () => {
    await press(sight.getByRole('button', { name: 'Keep on map' }));
    await expect(sight.getByRole('textbox', { name: 'Label of the line' })).toBeFocused();
    await page.keyboard.type('Flank');
    await sight.getByRole('textbox', { name: 'Name of A' }).fill('Post');
    await sight.getByRole('textbox', { name: 'Name of B' }).fill('Bridge');
    await expect(sight).toContainText('Bridge is seen from Post');
    const kept = page.getByRole('list', { name: 'Kept lines and views' });
    await expect(kept).toContainText('Post to Bridge · seen');
    await expectAccessible(page);
    await press(sight.getByRole('button', { name: 'Close the card; it stays on the map' }));
    await expect(sight).toHaveCount(0);
    await pressAt({ x: (gamma.x + aside.x) / 2, y: (gamma.y + aside.y) / 2 });
    await expect(sight).toContainText('Bridge is seen from Post');
    // With no tool in use, a drag moves an end of it.
    const before = await kept.innerText();
    await shell.drag(aside, alpha);
    await expect.poll(() => kept.innerText()).not.toBe(before);
    await shell.drag(alpha, aside);
    await press(page.getByRole('button', { name: 'More for Flank' }).first());
    await press(page.getByRole('menuitem', { name: 'Delete' }));
    await expect(kept).toHaveCount(0);
    await expect(sight).toHaveCount(0);
    await page.keyboard.press('l');
    await pressAt(gamma);
    await pressAt(aside);
    await expect(sight).toContainText('B is seen from A');
  });

  await test.step('the profile reads the same line, follows a drag, and is a table too', async () => {
    await press(tool('Elevation profile'));
    const figures = profile.getByRole('status');
    await expect(figures).toContainText(/\d+ m long, from \d+ m to \d+ m high/);
    const before = await figures.innerText();
    await shell.drag(aside, alpha);
    await expect(figures).not.toHaveText(before);
    await press(profile.getByRole('button', { name: 'Table' }));
    await expect(profile.getByRole('row')).toHaveCount(22);
    await press(profile.getByRole('button', { name: 'Clear the line' }));
    await expect(profile).toHaveCount(0);
  });

  await test.step('what can be seen starts from the menu of a place and follows a drag', async () => {
    if (input === 'touch') await shell.touch().longPress(alpha, LONG_PRESS_HELD_MS);
    else await page.mouse.click(alpha.x, alpha.y, { button: 'right' });
    await press(page.getByRole('menuitem', { name: 'Viewshed from here' }));
    await expect(viewshed).toContainText(/Worked out in \d+ ms · heights every 2 m · 1 worker/);
    await expect(viewshed).toContainText('WebAssembly kernels');
    // The height that the sight line was given holds here too: from there nothing is hidden.
    expect(await seen()).toBe('100.0');
    await viewshed.getByRole('textbox', { name: 'Eye height, m' }).fill('2');
    await expect.poll(seen).not.toBe('100.0');
    const first = await seen();
    await shell.drag(alpha, aside);
    await expect(viewshed).toContainText('Worked out');
    await expect.poll(seen).not.toBe(first);
    await expectAccessible(page);
  });

  await test.step('keys alone move the place and make a line, and Esc lets go of it', async () => {
    const eye = place('Place of the eye');
    await eye.focus();
    const first = await seen();
    for (let i = 0; i < 5; i += 1) await page.keyboard.press('Shift+ArrowRight');
    await expect(viewshed).toContainText('Worked out');
    await expect.poll(seen).not.toBe(first);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(viewshed).toHaveCount(0);

    await page.keyboard.press('p');
    await page.keyboard.press('Enter');
    await expect(place('Place A')).toHaveCount(1);
    await page.keyboard.press('Tab');
    await place('Place A').focus();
    // The first place moves 20 m to the west; the second is put where it was.
    await page.keyboard.press('Shift+ArrowLeft');
    await map.locator('canvas').focus();
    await page.keyboard.press('Enter');
    await expect(profile).toContainText('20 m long');
    await place('Place B').focus();
    await page.keyboard.press('ArrowRight');
    await expect(profile).toContainText('22 m long');
    await page.keyboard.press('Escape');
    await expect(profile).toContainText('Click the first place');
    await page.keyboard.press('Escape');
  });

  await test.step('the plain version of the kernels answers too, and the overlay says so', async () => {
    await page.evaluate(() =>
      // SAFETY: the preload script of the application put the bridge there.
      (window as unknown as { bridge: Bridge }).bridge.settings.set('terrain.kernelSet', 'ts'),
    );
    await page.reload();
    await expect(tool('Viewshed')).toBeEnabled({ timeout: 20_000 });
    await drawn(() => map.screenshot());
    await page.keyboard.press('s');
    await page.keyboard.press('Enter');
    await expect(viewshed).toContainText('TypeScript kernels');
    await page.keyboard.press('Control+Alt+KeyP');
    const overlay = page.getByRole('region', { name: 'Performance overlay' });
    await expect(overlay).toContainText('TypeScript');
    await page.keyboard.press('Control+Alt+KeyP');
  });
  expect(await shell.problems()).toEqual({ violations: [], blocked: [], errors: [] });
});
