/**
 * The terrain journey (M2 plan 10.5): a planner turns the slopes on, asks whether one place is seen from
 * another, reads the heights between them and along a line that was drawn, chooses a part of it, saves its
 * figures, asks from where that line is seen and what is seen from it, and sees what is visible from one
 * place and from two together, by pointer, by finger and by keys alone; then the same with the plain
 * version of the kernels.
 *
 * @remarks
 * The places are the fixture's landmarks; the shares of what can be seen are held by the tests of the
 * terrain service, so here they only have to add up and to change with the place.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Locator } from '@playwright/test';
import type { Bridge } from '../../src/preload/bridge.ts';
import { expectAccessible } from '../fixtures/accessibility.ts';
import { expect, test } from '../fixtures/app.ts';
import {
  closeGraphicsNotice,
  drawn,
  LANDMARKS,
  openPack,
  pointOf,
  showPanel,
} from '../fixtures/pack.ts';
import type { Point } from '../fixtures/touch.ts';

/** Longer than the time after which Chromium takes a press for a long one. */
const LONG_PRESS_HELD_MS = 600;

const middleOf = async (part: Locator): Promise<Point> => {
  const box = await part.boundingBox();
  if (box === null) throw new Error('e2e: it is not on the screen');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

test('slopes, a sight line, its heights and what can be seen from a place @journey', async ({
  launch,
  input,
}) => {
  const shell = await launch();
  const { page, press, pressAt } = shell;
  const map = await openPack(shell);
  // On a machine without graphics the notice of it would lie over the cards.
  const notice = page.getByRole('button', { name: 'Dismiss' });
  if ((await notice.count()) > 0) await press(notice);
  const tool = (name: string) => page.getByRole('button', { name: new RegExp(`^${name} \\(`) });
  const card = (name: string) => page.getByRole('region', { name, exact: true });
  const place = (name: string) => page.getByRole('button', { name, exact: true });
  const sight = card('Line of sight');
  const profile = card('Elevation profile');
  const viewshed = card('Viewshed');
  const seen = async (): Promise<string> =>
    /Visible\s*A target of this height is seen here\.\s*([\d.]+) %/.exec(
      await viewshed.innerText(),
    )?.[1] ?? '';
  await closeGraphicsNotice(shell);
  await expect(tool('Viewshed')).toBeEnabled();

  await test.step('slopes are drawn, with their legend', async () => {
    await showPanel(shell, 'Layers');
    const plain = await drawn(() => map.screenshot());
    await page.getByRole('switch', { name: 'Slope' }).click({ force: true });
    await expect(page.getByRole('list', { name: 'Classes of slope' })).toContainText('13–24°');
    await expect
      .poll(async () => (await drawn(() => map.screenshot())).equals(plain), { timeout: 10_000 })
      .toBe(false);
    await page.getByRole('switch', { name: 'Slope' }).click({ force: true });
    // Without a panel the map has room for the cards.
    await press(page.getByRole('button', { name: 'Close the panel' }));
    await press(page.getByRole('button', { name: /^Whole map/ }));
    await drawn(() => map.screenshot());
  });

  const [alpha, gamma] = await Promise.all([
    pointOf(map, LANDMARKS.alpha),
    pointOf(map, LANDMARKS.gamma),
  ]);
  // On the slope north of it: the cards cover the south-east of the map.
  const aside = { x: alpha.x - 20, y: alpha.y - 90 };

  await test.step('a key takes the tool up, also after a switch was used', async () => {
    await page.keyboard.press('w');
    await expect(sight).toContainText('Click the first place');
    await pressAt(gamma);
    await pressAt(alpha);
    await expect(sight).toContainText('B is hidden from A');
    await expect(sight).toContainText(/a height of [\d.]+ m would be seen/);
    await expect(sight).toContainText('Heights: Synthetic surface. Typical error 0.1 m;');
    await expectAccessible(page);
  });

  await test.step('a tap on an end and a tap on its new place move it', async () => {
    // PROJ gives 2101.4 m on the ground; a press is within a metre or two of a landmark.
    await expect(sight).toContainText(/(2099|210[0-3]) m · heights every 2 m/);
    await pressAt(alpha);
    await expect(sight).toContainText('Click the new place of B.');
    await pressAt(aside);
    await expect(sight).not.toContainText(/(2099|210[0-3]) m · heights/);
    await expect(sight).not.toContainText('Click the new place');
    // From high above, nothing is in the way.
    await sight.getByRole('textbox', { name: 'Eye height, m' }).fill('500');
    await expect(sight).toContainText('B is seen from A');
  });

  await test.step('a line is kept with names of its own, closed, and opened by a tap on it', async () => {
    await press(sight.getByRole('button', { name: 'Keep on map' }));
    await expect(sight.getByRole('textbox', { name: 'Label of the line' })).toBeFocused();
    await page.keyboard.type('Flank');
    await showPanel(shell, 'Drawings');
    await sight.getByRole('textbox', { name: 'Name of A' }).fill('Post');
    await sight.getByRole('textbox', { name: 'Name of B' }).fill('Bridge');
    await expect(sight).toContainText('Bridge is seen from Post');
    const kept = page
      .getByRole('group', { name: 'Everything drawn and kept on the map' })
      .getByRole('listitem');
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
    await press(kept.getByRole('button', { name: 'More for Flank' }));
    await press(page.getByRole('menuitem', { name: 'Remove' }));
    await expect(kept).toHaveCount(0);
    await expect(sight).toHaveCount(0);
    await page.keyboard.press('w');
    await pressAt(gamma);
    await pressAt(aside);
    await expect(sight).toContainText('B is seen from A');
  });

  await test.step('the profile reads the same line, follows a drag, and is a table too', async () => {
    await press(tool('Elevation profile'));
    const figures = profile.getByRole('status').filter({ hasText: 'm long' });
    await expect(figures).toContainText(/\d+ m long, from \d+ m to \d+ m high/);
    const before = await figures.innerText();
    await shell.drag(aside, alpha);
    await expect(figures).not.toHaveText(before);
    // The graph is painted, so it has to be painted again in another look.
    const graph = () =>
      profile.locator('canvas').evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
    const usual = await graph();
    for (const [name, isUsual] of [
      ['Day', false],
      ['Dark', true],
    ] as const) {
      await press(page.getByRole('button', { name: 'Display' }));
      await press(page.getByText(name, { exact: true }));
      await expect.poll(async () => (await graph()) === usual).toBe(isUsual);
      await page.keyboard.press('Escape');
    }
    await press(profile.getByRole('button', { name: 'Table' }));
    await expect(profile.getByRole('row')).toHaveCount(22);
    await press(profile.getByRole('button', { name: 'Clear the line' }));
    await expect(profile).toHaveCount(0);
  });

  await test.step('a drawn line shows its heights, and a sight line starts on its point', async () => {
    const menuAt = async (at: Point, name: string): Promise<void> => {
      if (input === 'touch') await shell.touch().longPress(at, LONG_PRESS_HELD_MS);
      else await page.mouse.click(at.x, at.y, { button: 'right' });
      await press(page.getByRole('menuitem', { name }));
    };
    await page.keyboard.press('d');
    await pressAt(gamma);
    await pressAt(aside);
    await page.keyboard.press('Enter');
    const drawings = page
      .getByRole('group', { name: 'Everything drawn and kept on the map' })
      .getByRole('listitem');
    await expect(drawings).toContainText(/≈ \d+ m up, ≈ \d+ m down/);
    const middle = { x: (gamma.x + aside.x) / 2, y: (gamma.y + aside.y) / 2 };
    await menuAt(middle, 'Elevation profile of this line');
    const heights = card('Elevation profile · Distance 1');
    await expect(heights).toContainText(/\d+ m · about \d+ m up, about \d+ m down/);
    await expect(heights).toContainText(/Steepest: about \d+ % for \d+ m/);
    await pressAt(await middleOf(heights.getByRole('img')));
    await expect(heights).toContainText(/At \d+ m: [\d.]+ m high · slope \d+° (up|down)/);
    await expect(heights).toContainText(/Under 6°: \d+ m/);
    await press(heights.getByRole('button', { name: 'Choose a part' }));
    await expect(heights).toContainText(/Chosen part: \d+ m/);
    const chosen = await heights.innerText();
    await heights.getByRole('slider', { name: 'Start of the chosen part' }).focus();
    await page.keyboard.press('Shift+ArrowRight');
    await expect(heights).not.toHaveText(chosen);
    await press(heights.getByRole('button', { name: 'True scale' }));
    await expect(heights).toContainText('Heights and lengths have the same scale.');
    const file = join(shell.userData, '..', 'heights.csv');
    await shell.app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = () => Promise.resolve({ canceled: false, filePath });
    }, file);
    await press(heights.getByRole('button', { name: 'Save…' }));
    await press(page.getByRole('menuitem', { name: /^Table file/ }));
    await expect(heights).toContainText('Saved.');
    expect(readFileSync(file, 'utf8')).toMatch(/Distance \(m\),Height \(m\).*\r?\n0\.0,/);
    await expectAccessible(page);

    // The kind of ground under the pointer, or in the middle of the map after a finger has lifted.
    await expect(page.locator('[data-area]')).toHaveText(/\S/);

    // Counted from a spot: the card and the status bar say from which, beside the elevation.
    const elevation = page.locator('[data-elevation]');
    const origin = page.getByRole('dialog', { name: 'Heights count from' });
    // Not on Gamma: on a small screen the card of the profile covers it.
    await menuAt(alpha, 'Count heights from here');
    await expect(heights).toContainText('Counted from the chosen spot.');
    await press(page.getByRole('button', { name: /^Heights count from/ }));
    await origin.getByRole('textbox', { name: 'Name of the spot' }).fill('Ford');
    await expect(elevation).toHaveText(/^([+−]\d+|0) m from Ford · Elev \d+ m$/);
    await expect(heights).toContainText('Counted from Ford.');
    await expectAccessible(page);
    await press(origin.getByText('Sea level'));
    await expect(heights).not.toContainText('Counted from');
    await page.keyboard.press('Escape');
    await expect(origin).toHaveCount(0);
    // A little beside the point: the sight line starts on it and takes the place of the card.
    await menuAt({ x: aside.x + 6, y: aside.y + 6 }, 'Line of sight from here');
    await expect(heights).toHaveCount(0);
    const end = await middleOf(place('Place A'));
    expect(Math.hypot(end.x - aside.x, end.y - aside.y)).toBeLessThan(2);
    await pressAt(gamma);
    await expect(sight).toContainText(/is (seen|hidden) from A/);
    await press(sight.getByRole('button', { name: 'Clear the line' }));

    // What a place sees of the line, then what is seen from the line itself.
    await menuAt(middle, 'Seen from…');
    const of = page.getByRole('region', { name: /^Distance 1, seen from/ });
    await expect(of).toContainText('Click the place on the map');
    await pressAt(alpha);
    await expect(of).toContainText(/Seen: \d+ m\s*Uncertain: \d+ m\s*Not seen: \d+ m/);
    await expectAccessible(page);
    await press(of.getByRole('button', { name: 'Close what is seen of the line' }));
    await menuAt(middle, 'Seen along this line');
    const along = card('Seen along Distance 1');
    await expect(along).toContainText(/0 m of \d+ m/);
    await along.getByRole('slider', { name: 'Place on the line' }).press('End');
    await expect(along).toContainText(/(\d+ m) of \1/);
    await press(along.getByText('The whole line'));
    await expect(along).toContainText(/Worked out at \d+ places/);
    await expect(along).toContainText(/From half of the line or more\s*[\d.]+ %/);
    await expectAccessible(page);
    await press(along.getByRole('button', { name: 'Close what is seen along the line' }));
    await press(drawings.getByRole('button', { name: 'More for Distance 1' }));
    await press(page.getByRole('menuitem', { name: 'Remove' }));
    await expect(drawings).toHaveCount(0);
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
    await press(viewshed.getByRole('button', { name: 'Fold Viewshed' }));
    await expect(viewshed.getByRole('textbox')).toHaveCount(0);
    await expect(viewshed).toContainText(/[\d.]+ % visible/);
    await press(viewshed.getByRole('button', { name: 'Unfold Viewshed' }));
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

  await test.step('a kept place and a new one are read together', async () => {
    await page.keyboard.press('s');
    await pressAt(alpha);
    await press(viewshed.getByRole('button', { name: 'Keep on map' }));
    await press(viewshed.getByRole('button', { name: 'With other places' }));
    const several = card('Seen by several');
    await expect(several).toContainText(/Seen by 1\s*[\d.]+ %/);
    await press(several.getByRole('button', { name: 'Add a place' }));
    await expect(several).toContainText('Click the new place on the map');
    await pressAt(aside);
    await expect(several).toContainText(/Seen by 2\s*[\d.]+ %/);
    await expectAccessible(page);
    await press(several.getByRole('button', { name: 'Close what several places see' }));
    await expect(several).toHaveCount(0);
  });

  await test.step('the plain version of the kernels answers too, and the overlay says so', async () => {
    await page.evaluate(() =>
      // SAFETY: the preload script of the application put the bridge there.
      (window as unknown as { bridge: Bridge }).bridge.settings.set('terrain.kernelSet', 'ts'),
    );
    // A window that is left with work that is not saved yet saves it and closes.
    await expect(page.getByRole('region', { name: 'Project bar' })).toContainText('Saved');
    await page.reload();
    await expect(tool('Viewshed')).toBeEnabled({ timeout: 20_000 });
    await press(page.getByRole('button', { name: /^Whole map/ }));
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
