/**
 * The measure journey (M1 plan 10.5): a planner measures the fixture's baseline by drag and by taps,
 * reads its bearing from each north, takes the area of a square, places range rings and measures a
 * distance with the keyboard alone.
 *
 * @remarks
 * The corners of the square and the point of the ring were computed once with PROJ 9.8.1
 * (`pyproj.Geod` on WGS 84) from the landmark alpha: 300 m east, then north, and 600 m south. PROJ
 * gives the square 89,998 m². Alpha and bravo are 1,000 m apart by construction of the fixture, and
 * grid north of zone 34 lies 1.8 degrees east of true north there.
 */
import { expectAccessible } from '../fixtures/accessibility.ts';
import { expect, SOFTWARE_GL, test } from '../fixtures/app.ts';
import { drawn, LANDMARKS, openPack, pointOf } from '../fixtures/pack.ts';
import type { Point } from '../fixtures/touch.ts';
import { view } from '../fixtures/view.ts';

/** Longer than the 500 ms of a long press. */
const LONG_PRESS_HELD_MS = 600;

/** A square of 300 m with alpha as its south-western corner. */
const SQUARE = [
  { latDeg: 38.00435507, lonDeg: 23.99349318 },
  { latDeg: 38.00435502, lonDeg: 23.99690885 },
  { latDeg: 38.00165223, lonDeg: 23.99690885 },
  LANDMARKS.alpha,
];
const SQUARE_M2 = 89_998;
/** 600 m due south of alpha. */
const ON_RING = { latDeg: 37.9962467, lonDeg: 23.99349318 };

test('measure: distance, bearing, area and range rings by pointer and by keys @journey @touch', async ({
  launch,
  input,
}) => {
  const shell = await launch();
  const { page, press, pressAt } = shell;
  const map = await openPack(shell);
  const chip = page.getByRole('group', { name: 'Measurement' });
  const main = chip.locator('[data-measure="main"]');
  const list = page.getByRole('list', { name: 'Measurements' });
  const row = (name: string) => list.getByRole('listitem').filter({ hasText: name });
  const tool = (name: string) => press(page.getByRole('button', { name, exact: true }));
  const alpha = await pointOf(map, LANDMARKS.alpha);
  const bravo = await pointOf(map, LANDMARKS.bravo);
  // 1000 m within 1 m.
  const BASELINE = /^(999|1000|1001) m · 088° grid$/;

  await test.step('the baseline reads 1000 m by a drag and by two taps', async () => {
    await tool('Distance (D)');
    await shell.drag(alpha, bravo);
    await expect(main).toHaveText(BASELINE);
    await press(chip.getByRole('button', { name: 'Close' }));
    await expect(chip).toBeHidden();
    await pressAt(alpha);
    await pressAt(bravo);
    await page.keyboard.press('Enter');
    await expect(main).toHaveText(BASELINE);
    await expect(row('Distance 2')).toContainText('1567 mils');
    await expectAccessible(page);
  });

  await test.step('the bearing names its north, and true north differs by the convergence', async () => {
    const choose = async (from: string, north: string): Promise<void> => {
      await press(page.getByRole('button', { name: `Bearings: ${from}` }));
      await press(page.getByText(north, { exact: true }));
      await page.keyboard.press('Escape');
      await expect(page.getByRole('radio')).toHaveCount(0);
    };
    await press(page.getByRole('button', { name: 'Bearings: grid' }));
    await expect(page.getByRole('dialog', { name: 'Bearings count from' })).toBeVisible();
    await expectAccessible(page);
    await page.keyboard.press('Escape');
    await choose('grid', 'True north');
    await expect(main).toHaveText(/^(999|1000|1001) m · 090° true$/);
    await expect(row('Distance 1')).toContainText('090° true');
    await choose('true', 'Magnetic north');
    await expect(main).toHaveText(/° magnetic$/);
    await choose('magnetic', 'Grid north');
    await expect(main).toHaveText(BASELINE);
  });

  await test.step('four taps on a square give its area within 0.1 %', async () => {
    await tool('Area (A)');
    for (const corner of SQUARE) await pressAt(await pointOf(map, corner));
    await press(chip.getByRole('button', { name: 'Done' }));
    await expect(main).toHaveText(/^\d+ m²$/);
    const squareMetres = Number.parseInt((await main.textContent()) ?? '', 10);
    expect(Math.abs(squareMetres - SQUARE_M2)).toBeLessThanOrEqual(SQUARE_M2 / 1000);
    await expectAccessible(page);
  });

  await test.step('a tap places range rings at the chosen radii', async () => {
    await tool('Range rings (R)');
    const radii = page.getByRole('textbox', { name: 'Ring radii in metres' });
    await radii.fill('200, 600');
    await press(page.getByRole('button', { name: 'Set', exact: true }));

    // A machine without graphics says so over the map; the message covers no control.
    if (SOFTWARE_GL) {
      const notice = await page
        .getByRole('status')
        .filter({ hasText: 'without graphics acceleration' })
        .boundingBox();
      if (notice === null) throw new Error('e2e: no message about graphics');
      for (const part of [
        page.getByRole('toolbar', { name: 'Measure' }),
        page.getByRole('toolbar', { name: 'Zoom' }),
        page.getByRole('toolbar', { name: 'North and tilt' }),
        page.getByRole('region', { name: 'Layers' }),
        radii,
        page.getByRole('button', { name: 'Set', exact: true }),
      ]) {
        const box = await part.boundingBox();
        if (box === null) throw new Error('e2e: a part of the workspace is not shown');
        const overlaps =
          box.x < notice.x + notice.width &&
          notice.x < box.x + box.width &&
          box.y < notice.y + notice.height &&
          notice.y < box.y + box.height;
        expect.soft(overlaps, String(part)).toBe(false);
      }
    }

    const onRing = await pointOf(map, ON_RING);
    const clip = { x: onRing.x - 10, y: onRing.y - 10, width: 20, height: 20 };
    const picture = (): Promise<Buffer> => page.screenshot({ clip });
    const bare = await drawn(picture);
    await pressAt(alpha);
    await expect(row('Range rings 4')).toContainText('200 m · 600 m');
    // The ring passes where 600 m from the centre is.
    await expect.poll(async () => (await picture()).equals(bare)).toBe(false);
    await expectAccessible(page);

    await tool('Distance (D)');
    await pressAt(alpha);
    await pressAt(onRing);
    await expect(main).toHaveText(/^(599|600|601) m · /);
  });

  await test.step('each tap adds a leg, also right beside the last one, and a point can be taken back', async () => {
    const { x, y } = await pointOf(map, ON_RING);
    const metres = async () => Number.parseInt((await main.textContent()) ?? '', 10);
    // Where the buttons stood when the chip was beside the leg: up and to the right of its middle.
    await pressAt({ x: x + 60, y: (alpha.y + y) / 2 - 42 });
    await pressAt(alpha);
    await page.keyboard.press('Control+KeyZ');
    await press(chip.getByRole('button', { name: 'Done' }));
    await expect(chip.getByRole('button', { name: 'Add leg' })).toBeVisible();
    const finished = await metres();
    expect(finished).toBeGreaterThan(650);
    // Less than with the leg back to alpha, which was taken back.
    expect(finished).toBeLessThan(1400);
    // The menu at the pointer goes on with it, up to where it was opened, and finishes it.
    const openMenu = (at: Point) =>
      input === 'touch'
        ? shell.touch().longPress(at, LONG_PRESS_HELD_MS)
        : page.mouse.click(at.x, at.y, { button: 'right' });
    await openMenu(alpha);
    await press(page.getByRole('menuitem', { name: 'Add leg to here' }));
    await expect(chip.getByRole('button', { name: 'Done' })).toBeVisible();
    await openMenu(alpha);
    await expectAccessible(page);
    await press(page.getByRole('menuitem', { name: 'Finish' }));
    await expect(row('Distance 6')).toBeVisible();
    await expect.poll(metres).toBeGreaterThan(1400);
  });

  await test.step('the map is moved while a distance is drawn, and the drawing stays on its ground', async () => {
    const { lonE7 } = await view(map);
    await press(chip.getByRole('button', { name: 'Close' }));
    await pressAt(alpha);
    const [y, near, far] = [alpha.y + 80, alpha.x + 40, alpha.x + 140];
    if (input === 'touch') {
      await shell.touch().twoFingers((share) => {
        const x = near + (far - near) * share;
        return [
          { x: x - 60, y },
          { x: x + 60, y },
        ];
      });
    } else {
      await page.mouse.move(near, y);
      await page.mouse.down({ button: 'middle' });
      await page.mouse.move(far, y, { steps: 6 });
      await page.mouse.up({ button: 'middle' });
    }
    await expect.poll(async () => (await view(map)).lonE7).toBeLessThan(lonE7);
    await pressAt(await pointOf(map, LANDMARKS.bravo));
    await press(chip.getByRole('button', { name: 'Done' }));
    await expect(main).toHaveText(BASELINE);
    await expect(row('Distance 7')).toBeVisible();
  });

  await test.step('with the keyboard alone: a tool key, arrows and Enter, twice at the end', async () => {
    // The map's own canvas; the one over it takes no keys.
    const canvas = map.getByRole('region', { name: 'Map' });
    await canvas.focus();
    await page.keyboard.press('Escape');
    await page.keyboard.press('KeyD');
    await page.keyboard.press('Enter');
    for (let i = 0; i < 2; i += 1) {
      const { lonE7 } = await view(map);
      await page.keyboard.press('ArrowRight');
      await expect.poll(async () => (await view(map)).lonE7).toBeGreaterThan(lonE7);
    }
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await expect(row('Distance 8')).toContainText(/[1-9]\d* m · \d{3}° grid/);
    // The menu of the place at the centre, by its key.
    await page.keyboard.press('Shift+F10');
    await expect(page.getByRole('menu')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);
    await expectAccessible(page);
  });

  expect(await shell.problems()).toEqual({ violations: [], blocked: [], errors: [] });
  await shell.quit();
});
