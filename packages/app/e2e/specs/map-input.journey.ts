/**
 * The map-input journey (M0 plan 10.5): the empty map pans and zooms by mouse, keys and touch, and
 * turns and tilts by keys (M1 plan 8).
 *
 * @remarks
 * The map is one colour, so the view is read from the attributes that the map region publishes when a
 * movement ends, the turn from the compass needle and the tilt from the name of the tilt button.
 */
import { expect, test } from '../fixtures/app.ts';
import { openCard } from '../fixtures/bar.ts';
import { view } from '../fixtures/view.ts';

const DRAG_PX = 200;

test('map-input: the map pans and zooms by mouse, keys and touch @journey @touch', async ({
  launch,
  input,
}) => {
  const shell = await launch();
  const { page } = shell;
  const map = page.getByRole('application', { name: 'Map' });
  await expect(map).toHaveAttribute('data-zoom-milli', /^\d+$/);
  const box = await map.boundingBox();
  if (box === null) throw new Error('the map has no box');
  // Below the centre, clear of any message over the top of the map.
  const from = { x: box.x + box.width / 2 - DRAG_PX / 2, y: box.y + box.height * 0.7 };
  const to = { x: from.x + DRAG_PX, y: from.y };
  const start = await view(map);

  await test.step(`a ${input} drag to the right moves the centre west`, async () => {
    await shell.drag(from, to);
    await expect.poll(async () => (await view(map)).lonE7).toBeLessThan(start.lonE7);
  });

  if (input === 'touch') {
    await test.step('a pinch zooms', async () => {
      const before = await view(map);
      await shell.touch().pinch({ x: box.x + box.width / 2, y: from.y }, 120, 320);
      await expect.poll(async () => (await view(map)).zoomMilli).toBeGreaterThan(before.zoomMilli);
    });
  } else {
    await test.step('the arrow keys pan', async () => {
      const canvas = map.locator('canvas');
      let before = await view(map);
      await canvas.press('ArrowRight');
      await expect.poll(async () => (await view(map)).lonE7).toBeGreaterThan(before.lonE7);
      before = await view(map);
      await canvas.press('ArrowUp');
      await expect.poll(async () => (await view(map)).latE7).toBeGreaterThan(before.latE7);
    });

    await test.step('plus and minus zoom; Shift and an arrow turn or tilt', async () => {
      const canvas = map.locator('canvas');
      const { zoomMilli } = await view(map);
      await canvas.press('Equal');
      await expect.poll(async () => (await view(map)).zoomMilli).toBeGreaterThan(zoomMilli);
      await canvas.press('Minus');
      await expect.poll(async () => (await view(map)).zoomMilli).toBeLessThanOrEqual(zoomMilli);
      const needle = page.getByRole('button', { name: 'Reset north' }).locator('path');
      await canvas.press('Shift+ArrowRight');
      await expect(needle).toHaveAttribute('transform', /^rotate\(-?[1-9]/);
      await canvas.press('Shift+ArrowUp');
      const card = await openCard(shell, 'View');
      await expect(card.getByRole('button', { name: /^Tilt [1-9]\d*° / })).toBeVisible();
    });
  }

  await expect(page.locator('canvas')).toHaveCount(1);
  expect(await shell.problems()).toEqual({ violations: [], blocked: [], errors: [] });
  await shell.quit();
});
