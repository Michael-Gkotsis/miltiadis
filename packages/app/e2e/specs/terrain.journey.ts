/**
 * The terrain journey (M2 plan 10.5): a planner turns the slopes on, asks whether one place is seen from
 * another, reads the heights between them, and sees what is visible from a place, by pointer and by key.
 *
 * @remarks
 * The places are the fixture's landmarks; the shares of what can be seen are held by the tests of the
 * terrain service, so here they only have to add up and to change with the place.
 */
import { expectAccessible } from '../fixtures/accessibility.ts';
import { expect, test } from '../fixtures/app.ts';
import { drawn, LANDMARKS, openPack, pointOf } from '../fixtures/pack.ts';

test('slopes, a sight line, its heights and what can be seen from a place @journey', async ({
  launch,
}) => {
  const shell = await launch();
  const { page } = shell;
  const map = await openPack(shell);
  const tool = (name: string) => page.getByRole('button', { name: new RegExp(`^${name} \\(`) });
  const card = (name: string) => page.getByRole('region', { name, exact: true });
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

  const [alpha, bravo] = await Promise.all([
    pointOf(map, LANDMARKS.alpha),
    pointOf(map, LANDMARKS.bravo),
  ]);
  const sight = card('Line of sight');
  await test.step('a key takes the tool up, also after a switch was used', async () => {
    await page.keyboard.press('l');
    await expect(sight).toContainText('Click the first place');
    await page.mouse.click(alpha.x, alpha.y);
    await page.mouse.click(bravo.x, bravo.y);
    await expect(sight).toContainText(/B is (seen|hidden)|Uncertain/);
    // From high above, the same place is seen.
    await sight.getByRole('textbox', { name: 'Eye height, m' }).fill('500');
    await expect(sight).toContainText('B is seen from A');
    await expectAccessible(page);
  });

  await test.step('the profile reads the same line, as a table too', async () => {
    await tool('Elevation profile').click();
    const profile = card('Elevation profile');
    await expect(profile).toContainText(/\d+ m long, from \d+ m to \d+ m high/);
    await profile.getByRole('button', { name: 'Table' }).click();
    await expect(profile.getByRole('row')).toHaveCount(22);
    await profile.getByRole('button', { name: 'Clear the line' }).click();
    await expect(profile).toHaveCount(0);
  });

  await test.step('what can be seen follows the place, and Esc lets go of it', async () => {
    const viewshed = card('Viewshed');
    const seen = async (): Promise<string> =>
      /Visible\s*([\d.]+) %/.exec(await viewshed.innerText())?.[1] ?? '';
    await tool('Viewshed').click();
    await page.mouse.click(alpha.x, alpha.y);
    await expect(viewshed).toContainText('Worked out in');
    // The height that the sight line was given holds here too: from there nothing is hidden.
    expect(await seen()).toBe('100.0');
    await viewshed.getByRole('textbox', { name: 'Eye height, m' }).fill('2');
    await expect.poll(seen).not.toBe('100.0');
    const first = await seen();
    await page.mouse.move(alpha.x, alpha.y);
    await page.mouse.down();
    await page.mouse.move(bravo.x, bravo.y, { steps: 6 });
    await page.mouse.up();
    await expect(viewshed).toContainText('Worked out in');
    await expect.poll(seen).not.toBe(first);
    await expectAccessible(page);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(viewshed).toHaveCount(0);
  });
  expect(await shell.problems()).toEqual({ violations: [], blocked: [], errors: [] });
});
