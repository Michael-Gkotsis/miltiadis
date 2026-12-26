/**
 * The 3D journey (M2 plan, T44): a planner raises the hills, sees where a sight line meets them, works on
 * them with the tools of the flat map, and lays the map flat again.
 *
 * @remarks
 * The figures of the sight line are held by the terrain journey and by the tests of the terrain service;
 * here they have to be the same in 3D as on the flat map.
 */
import { expectAccessible } from '../fixtures/accessibility.ts';
import { expect, test } from '../fixtures/app.ts';
import { closeCard, openCard, pressInCard, terrainToolsReady } from '../fixtures/bar.ts';
import {
  closeGraphicsNotice,
  drawn,
  LANDMARKS,
  openPack,
  pointOf,
  showPanel,
} from '../fixtures/pack.ts';

test('the tools of the flat map work on raised hills, with the same figures @journey', async ({
  launch,
}) => {
  const shell = await launch();
  const { page, press, pressAt } = shell;
  // Without graphics acceleration a picture of raised ground takes long, so no movement is played.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const map = await openPack(shell);
  // On a machine without graphics the notice of it would lie over the cards.
  const notice = page.getByRole('button', { name: 'Dismiss' });
  if ((await notice.count()) > 0) await press(notice);
  const card = (name: string) => page.getByRole('region', { name, exact: true });
  const button = (name: string | RegExp) => page.getByRole('button', { name });
  const picture = () => drawn(() => map.screenshot());
  const sight = card('Line of sight');
  const relief = button(/^3D map/);
  const views = card('Views');
  const { alpha, gamma } = LANDMARKS;

  await closeGraphicsNotice(shell);
  await terrainToolsReady(shell);
  await page.keyboard.press('w');
  await pressAt(await pointOf(map, gamma));
  await pressAt(await pointOf(map, alpha));
  await expect(sight).toContainText('B is hidden from A');
  const flat = await picture();
  // Last, when the graph has its size and the card says how it is drawn.
  await expect(sight).toContainText('times as large as lengths');
  const figures = await sight.innerText();

  await test.step('the button raises the hills, and the sight line keeps its figures', async () => {
    await press(relief);
    await expect(relief).toHaveAttribute('aria-pressed', 'true');
    expect((await picture()).equals(flat)).toBe(false);
    expect(await sight.innerText()).toBe(figures);
    await expectAccessible(page);
  });

  await test.step('hills shown too high are said beside the scale, and nothing else changes', async () => {
    await pressInCard(shell, 'View', 'Heights ×1');
    await expect(button('Heights ×2')).toBeVisible();
    await closeCard(shell);
    await expect(page.getByText('Heights ×2', { exact: true })).not.toHaveCount(0);
    expect(await sight.innerText()).toBe(figures);
    await showPanel(shell, 'Views');
    await press(views.getByRole('button', { name: 'Keep this view…' }));
    await press(
      page.getByRole('dialog', { name: 'Keep this view' }).getByRole('button', { name: 'Keep' }),
    );
    await expect(views.getByRole('listitem')).toContainText('3D, 1:');
    await showPanel(shell, 'Drawings');
  });

  await test.step('another look changes the colours and leaves the hills raised', async () => {
    // A piece of bare ground: the cards and buttons over the map change their colours without it.
    const box = await map.boundingBox();
    if (box === null) throw new Error('the map has no box');
    const [x, y] = [box.x + box.width * 0.15, box.y + box.height * 0.79];
    const clip = { x, y, width: 24, height: 24 };
    const ground = () => drawn(() => page.screenshot({ clip }));
    const before = await ground();
    // For a picture of a part of the page Playwright puts the mouse in the middle of the window. By touch the
    // graph lies there and reads a place, so the card is taken as it stands after the first picture.
    const read = await sight.innerText();
    await openCard(shell, 'Project');
    await press(page.getByText('Night', { exact: true }));
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await ground()).equals(before)).toBe(false);
    await expect(relief).toHaveAttribute('aria-pressed', 'true');
    expect(await sight.innerText()).toBe(read);
  });

  await test.step('a place is taken hold of where it stands on the hill', async () => {
    // Folded, the card leaves the places free.
    await press(sight.getByRole('button', { name: 'Fold Line of sight' }));
    const at = await pointOf(map, alpha);
    await pressAt(at);
    await expect(sight).toContainText('Click the new place of B.');
    await pressAt({ x: at.x - 30, y: at.y - 40 });
    await expect(sight).not.toHaveText(figures);
    await press(sight.getByRole('button', { name: 'Clear the line' }));
    await page.keyboard.press('Escape');
  });

  await test.step('a line is drawn on the hills and found again under the pointer', async () => {
    await page.keyboard.press('d');
    const [a, b] = [await pointOf(map, gamma), await pointOf(map, alpha)];
    await pressAt(a);
    await pressAt(b);
    await page.keyboard.press('Enter');
    const drawings = page
      .getByRole('group', { name: 'Everything drawn and kept on the map' })
      .getByRole('listitem');
    await expect(drawings).toContainText(/≈ \d+ m up, ≈ \d+ m down/);
    await press(drawings.getByRole('button', { name: 'More for Distance 1' }));
    await press(page.getByRole('menuitem', { name: 'Remove' }));
  });

  await test.step('the key lays the map flat, as it was', async () => {
    await page.keyboard.press('z');
    await expect(relief).toHaveAttribute('aria-pressed', 'false');
    const flatView = await openCard(shell, 'View');
    await expect(flatView.getByRole('button', { name: /^Heights ×/ })).toBeDisabled();
    await expect(flatView.getByRole('button', { name: /^Tilt 0°/ })).toBeVisible();
    await closeCard(shell);
  });

  await test.step('a view that was kept brings the hills back as high as they were', async () => {
    await showPanel(shell, 'Views');
    await press(views.getByRole('button', { name: /^View 1/ }));
    await expect(relief).toHaveAttribute('aria-pressed', 'true');
    const raisedView = await openCard(shell, 'View');
    await expect(raisedView.getByRole('button', { name: /^Heights ×2/ })).toBeVisible();
  });
  expect(await shell.problems()).toEqual({ violations: [], blocked: [], errors: [] });
});
