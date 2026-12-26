/**
 * The map-input journey (M0 plan 10.5): the empty map pans and zooms by mouse, keys and touch, and
 * turns and tilts by keys (M1 plan 8).
 *
 * @remarks
 * The map is one colour, so the view is read from the attributes that the map region publishes when a
 * movement ends, the turn from the compass needle and the tilt from the name of the tilt button. The bar at the top is here too: its cards open and close by pointer and keys (ADR-0101).
 */
import type { Locator } from '@playwright/test';
import { expect, test } from '../fixtures/app.ts';
import { openCard, toolChip } from '../fixtures/bar.ts';
import { showPanel } from '../fixtures/pack.ts';
import { view } from '../fixtures/view.ts';

const DRAG_PX = 200;

test('map-input: the map pans and zooms by mouse, keys and touch @journey @touch', async ({
  launch,
  input,
}) => {
  const shell = await launch();
  const { page, press } = shell;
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

  await test.step('the bar at the top opens its cards by pointer and by keys, and gives the focus back', async () => {
    const words = page.getByRole('toolbar', { name: 'Functions' });
    const word = (name: string) => words.getByRole('button', { name, exact: true });
    const card = (name: string) => page.getByRole('region', { name, exact: true });
    const isHere = (it: Locator) => it.evaluate((element) => element === document.activeElement);
    await map.locator('canvas').focus();
    await openCard(shell, 'Draw');
    // The pointer that passes a word opens its card, and the press that follows does not close it.
    await openCard(shell, 'Measure');
    await expect(card('Draw')).toHaveCount(0);
    if (input === 'mouse') {
      await page.keyboard.press('ArrowRight');
      await expect(card('Measure').getByRole('button', { name: 'Distance (D)' })).toBeFocused();
      for (let i = 0; i < 3; i += 1) await page.keyboard.press('ArrowRight');
      // Past its edge the next card is open. Without a pack nothing can be raised, so the tilt is first.
      await expect(card('View').getByRole('button', { name: /^Tilt/ })).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(card('View')).toHaveCount(0);
      await expect(map.locator('canvas')).toBeFocused();
      await word('Export').focus();
      await page.keyboard.press('Enter');
      await expect(card('Export')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(word('Export')).toBeFocused();
      // An arrow goes through a card and changes nothing that it passes.
      await page.keyboard.press('Escape');
      await word('View').focus();
      await page.keyboard.press('ArrowDown');
      const system = card('View').getByRole('button', { name: /^WGS 84 MGRS/ });
      for (let i = 0; i < 9 && !(await isHere(system)); i += 1)
        await page.keyboard.press('ArrowDown');
      await expect(system).toBeFocused();
      await page.keyboard.press('ArrowRight');
      await expect(system).toBeVisible();
      await expect(card('View').getByRole('button', { name: /^Grid north/ })).toBeFocused();
      await page.keyboard.press('Escape');
      await word('Project').focus();
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowDown');
      await expect(card('Project').getByRole('button', { name: /^New project/ })).toBeFocused();
      await page.keyboard.press('ArrowUp');
      await page.keyboard.press('ArrowRight');
      await expect(card('Project').getByRole('radio', { name: 'Day' })).toBeFocused();
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowDown');
      await expect(card('Project').getByRole('radio', { name: 'Night' })).toBeFocused();
      await expect(card('Project').getByRole('radio', { name: 'Dark' })).toBeChecked();
      // A window over the card closes alone, and gives the focus back to it.
      await page.keyboard.press('Control+o');
      const projects = page.getByRole('dialog', { name: 'Projects' });
      await expect(projects).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(projects).toHaveCount(0);
      await expect(card('Project').getByRole('radio', { name: 'Night' })).toBeFocused();
      // Wherever the focus is, `Esc` closes the card first.
      await page.getByRole('button', { name: /^Lists/ }).focus();
      await page.keyboard.press('Escape');
      await expect(card('Project')).toHaveCount(0);
      await showPanel(shell, 'Drawings');
      const tabs = page.getByRole('toolbar', { name: 'Lists' });
      await tabs.getByRole('button', { name: 'Drawings' }).focus();
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('Enter');
      await expect(page.getByRole('region', { name: 'Layers', exact: true })).toBeVisible();
      await expect(tabs.getByRole('button', { name: 'Layers' })).toBeFocused();
    } else await press(word('Measure'));
    await expect(words.getByRole('button', { expanded: true })).toHaveCount(0);
    // A press on the map closes a card, and a key that takes up a tool does too.
    await openCard(shell, 'View');
    await shell.pressAt({ x: box.x + box.width * 0.9, y: box.y + box.height * 0.8 });
    await expect(card('View')).toHaveCount(0);
    await openCard(shell, 'View');
    await page.keyboard.press('d');
    await expect(card('View')).toHaveCount(0);
    // The tool in hand is put down and taken up again in the bar itself.
    const chip = toolChip(page, 'Distance');
    for (const isOn of ['false', 'true']) {
      await press(chip);
      await expect(chip).toHaveAttribute('aria-pressed', isOn);
    }
  });
  expect(await shell.problems()).toEqual({ violations: [], blocked: [], errors: [] });
  await shell.quit();
});
