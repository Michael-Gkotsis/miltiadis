/**
 * The measure journey (M1 plan 10.5): a planner measures the fixture's baseline by drag and by taps,
 * reads its bearing from each north, takes the area of a square, places range rings and measures a
 * distance with the keyboard alone. What was drawn is then changed: legs, points, labels, rings, and
 * the shape of a line: along roads, curved or bent.
 *
 * @remarks
 * The corners of the square and the point of the ring were computed once with PROJ 9.8.1
 * (`pyproj.Geod` on WGS 84) from the landmark alpha: 300 m east, then north, and 600 m south. PROJ
 * gives the square 89,998 m². Alpha and bravo are 1,000 m apart by construction of the fixture, and
 * grid north of zone 34 lies 1.8 degrees east of true north there. The two places on roads meet over
 * the end that both roads share: 570.3 m straight, 925.4 m along them (PROJ, from the generator's lines).
 */
import { expectAccessible } from '../fixtures/accessibility.ts';
import { expect, SOFTWARE_GL, test } from '../fixtures/app.ts';
import { drawn, LANDMARKS, openPack, pointOf, showPanel } from '../fixtures/pack.ts';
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
/** On the tertiary road and on the secondary one, which part at the same junction. */
const ON_ROADS = [
  { latDeg: 37.99857526, lonDeg: 24.00589242 },
  { latDeg: 37.99879854, lonDeg: 23.99940538 },
] as const;

test('measure: distance, bearing, area and range rings by pointer and by keys @journey @touch', async ({
  launch,
  input,
}) => {
  const shell = await launch();
  const { page, press, pressAt } = shell;
  const map = await openPack(shell);
  const chip = page.getByRole('group', { name: 'Measurement' });
  const main = chip.locator('[data-measure="main"]');
  const list = page.getByRole('group', { name: 'Everything drawn and kept on the map' });
  const row = (name: string) => list.getByRole('listitem').filter({ hasText: name });
  const tool = (name: string) => press(page.getByRole('button', { name, exact: true }));
  const alpha = await pointOf(map, LANDMARKS.alpha);
  const bravo = await pointOf(map, LANDMARKS.bravo);
  const legs = (name: string) =>
    page.getByRole('list', { name: `Legs of ${name}` }).getByRole('listitem');
  const openMenu = (at: Point) =>
    input === 'touch'
      ? shell.touch().longPress(at, LONG_PRESS_HELD_MS)
      : page.mouse.click(at.x, at.y, { button: 'right' });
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
      await expect(page.getByRole('dialog', { name: 'Bearings count from' })).toBeHidden();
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
    await tool('Range rings (C)');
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
        page.getByRole('region', { name: 'Drawings', exact: true }),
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
    // Where the buttons stood when the chip was beside the leg: up and to the right of its middle,
    // and too far from the corner of the area to join it.
    await pressAt({ x: x + 80, y: (alpha.y + y) / 2 - 42 });
    await pressAt(alpha);
    // The key must not overtake the tap on a busy machine: it would take the point before.
    await expect.poll(metres).toBeGreaterThan(1400);
    await page.keyboard.press('Control+KeyZ');
    await press(chip.getByRole('button', { name: 'Done' }));
    await expect(chip.getByRole('button', { name: 'Add leg' })).toBeVisible();
    // Less than with the leg back to alpha, which was taken back; the readout follows a frame later.
    await expect.poll(metres).toBeLessThan(1400);
    const finished = await metres();
    expect(finished).toBeGreaterThan(650);
    // The menu at the pointer goes on with it from its nearest point, up to where it was opened, and
    // finishes it: it is the same distance, now with three legs.
    const beyond = { x: x + 120, y: (alpha.y + y) / 2 - 42 };
    await openMenu(beyond);
    await press(page.getByRole('menuitem', { name: 'Add leg to here' }));
    await expect(chip.getByRole('button', { name: 'Done' })).toBeVisible();
    await openMenu(beyond);
    await expectAccessible(page);
    await press(page.getByRole('menuitem', { name: 'Finish' }));
    await expect.poll(metres).toBeGreaterThan(finished);
    await expect(main).toHaveText(/ · 3 legs$/);
    await expect(row('Distance 5')).toContainText('3 legs');
    await expect(legs('Distance 5')).toHaveCount(3);

    // From a point in the middle a leg branches off, and is a leg of the same distance.
    await openMenu({ x, y });
    await press(page.getByRole('menuitem', { name: 'Start a leg here' }));
    await pressAt({ x: x - 90, y: y - 20 });
    await page.keyboard.press('Enter');
    await expect(legs('Distance 5')).toHaveCount(4);
    // One leg goes, the others stay.
    await press(page.getByRole('button', { name: 'Remove Leg 4 of Distance 5' }));
    await expect(legs('Distance 5')).toHaveCount(3);
  });

  await test.step('a drawing chosen in the list is lit up, gets a label, and its point is moved', async () => {
    await page.keyboard.press('KeyV');
    const middle = { x: (alpha.x + bravo.x) / 2, y: (alpha.y + bravo.y) / 2 };
    const clip = { x: middle.x - 8, y: middle.y - 8, width: 16, height: 16 };
    const picture = (): Promise<Buffer> => page.screenshot({ clip });
    const entry = page.getByRole('button', { name: /^Distance 1 / });
    await press(chip.getByRole('button', { name: 'Close' }));
    const plain = await drawn(picture);
    if (input !== 'touch') {
      // The canvas over the map is there only while something is lit up or drawn. (A screenshot would
      // take the mouse off the row.)
      const lit = map.locator('canvas[aria-hidden="true"]');
      await expect(lit).toHaveCount(0);
      await entry.hover();
      await expect(lit).toHaveCount(1);
      await page.mouse.move(alpha.x, alpha.y + 200);
      await expect(lit).toHaveCount(0);
    }
    await press(entry);
    await expect.poll(async () => (await picture()).equals(plain)).toBe(false);
    await page.getByRole('textbox', { name: 'Label' }).fill('Route north');
    await expect(row('Route north')).toContainText('1000 m');
    await expectAccessible(page);
    await shell.drag(bravo, { x: bravo.x, y: bravo.y - 60 });
    await expect(row('Route north')).not.toContainText('088° grid');
    await shell.drag({ x: bravo.x, y: bravo.y - 60 }, bravo);
    await expect(row('Route north')).toContainText('088° grid');
    // The same without a drag: the point is chosen in the menu, and sent to a place by the menu.
    await openMenu(bravo);
    await press(page.getByRole('menuitem', { name: 'Edit' }));
    await openMenu({ x: bravo.x, y: bravo.y - 60 });
    await press(page.getByRole('menuitem', { name: 'Move the chosen point here' }));
    await expect(row('Route north')).not.toContainText('088° grid');
    await shell.drag({ x: bravo.x, y: bravo.y - 60 }, bravo);
    await expect(row('Route north')).toContainText('088° grid');
  });

  await test.step('rings are resized by slider and wheel, added, and coloured', async () => {
    await press(page.getByRole('button', { name: /^Range rings 4 / }));
    const radius = page.getByRole('slider', { name: 'Radius' });
    await expect(radius).toHaveCount(2);
    await radius.first().press('ArrowRight');
    await expect(row('Range rings 4')).toContainText('210 m · 600 m');
    if (input !== 'touch') {
      const { zoomMilli } = await view(map);
      await page.mouse.move(alpha.x + 5, alpha.y - 5);
      await page.mouse.wheel(0, -100);
      await expect(row('Range rings 4')).toContainText('220 m · 600 m');
      expect((await view(map)).zoomMilli).toBe(zoomMilli);
    }
    await press(page.getByRole('button', { name: 'Add ring' }));
    await expect(radius).toHaveCount(3);
    await press(page.getByRole('button', { name: 'Colour: none, Ring 1' }));
    await press(page.getByText('red', { exact: true }));
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Colour: red, Ring 1' })).toBeVisible();
    await expectAccessible(page);
    await page.keyboard.press('Escape');
    await expect(radius).toHaveCount(0);
  });

  await test.step('a text is typed where it stands, and a tool says its key', async () => {
    if (input !== 'touch') {
      // On its way there: a tooltip waits for a mouse that moves after a key.
      await page.mouse.move(alpha.x, alpha.y);
      await page.getByRole('button', { name: 'Bearing (N)' }).hover();
      await expect(page.getByRole('tooltip')).toContainText('Bearing');
      await expectAccessible(page);
    }
    await tool('Draw (X)');
    await tool('Text (T)');
    await pressAt({ x: alpha.x - 60, y: alpha.y + 60 });
    await page.getByRole('textbox', { name: 'Text' }).fill('Σημείο 1');
    await page.keyboard.press('Enter');
    // The field on the map is gone: the one of the card takes its place.
    await expect(
      page
        .getByRole('region', { name: 'The chosen drawing' })
        .getByRole('textbox', { name: 'Text' }),
    ).toHaveValue('Σημείο 1');
    await expect(row('Σημείο 1')).toBeVisible();
    await tool('Distance (D)');
  });

  await test.step('the map is moved while a distance is drawn, and the drawing stays on its ground', async () => {
    const { lonE7 } = await view(map);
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
    // With its layer off, a drawing has no readout to act on it.
    await showPanel(shell, 'Layers');
    const layers = page.getByRole('region', { name: 'Layers' });
    const layer = layers.locator('label').filter({ hasText: 'Measurements' });
    await press(layer);
    await expect(chip).toBeHidden();
    await press(layer);
    await expect(main).toHaveText(BASELINE);
    await showPanel(shell, 'Drawings');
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

  await test.step('a point that is let go near another joins it exactly', async () => {
    // The keys have moved the map; the tool is still chosen.
    const [alpha, bravo] = [
      await pointOf(map, LANDMARKS.alpha),
      await pointOf(map, LANDMARKS.bravo),
    ];
    const beside = { x: bravo.x + 8, y: bravo.y + 6 };
    await pressAt(beside);
    await pressAt({ x: alpha.x + 8, y: alpha.y + 6 });
    await press(chip.getByRole('button', { name: 'Done' }));
    // From bravo to alpha exactly: the way back of the baseline, read on the grid of zone 35.
    await expect(main).toHaveText(/^(999|1000|1001) m · 272° grid$/);
    await expectAccessible(page);
  });

  await test.step('a point is added to a leg where the menu was opened, and taken out again', async () => {
    const [a, b] = [await pointOf(map, LANDMARKS.alpha), await pointOf(map, LANDMARKS.bravo)];
    // Away from the points of the other drawings; the baseline lies under the same line, and the newest is meant.
    const part = { x: a.x + (b.x - a.x) * 0.87, y: a.y + (b.y - a.y) * 0.87 };
    await press(page.getByRole('button', { name: 'Select (V)', exact: true }));
    await openMenu(part);
    await press(page.getByRole('menuitem', { name: /^Add a point here/ }));
    // Two legs, within the pixel that was pressed.
    await expect(legs('Distance 9')).toHaveCount(2);
    await expect(legs('Distance 9').first()).toContainText(/^Leg 1(12|13)\d m /);
    await expect(legs('Distance 9').last()).toContainText(/^Leg 2(86|87)\d m /);
    await openMenu(part);
    await press(page.getByRole('menuitem', { name: 'Take this point out' }));
    await expect(legs('Distance 9')).toHaveCount(0);
    await expect(main).toHaveText(/^(999|1000|1001) m · 272° grid$/);
    await tool('Distance (D)');
  });

  await test.step('a line follows the roads, is curved, bent and held to fixed angles, and its label is styled', async () => {
    const [from, to] = [await pointOf(map, ON_ROADS[0]), await pointOf(map, ON_ROADS[1])];
    // In the list, because the readout makes room for the prompt while a leg is bent.
    const metres = async () =>
      Number(/^Distance 10(\d+) m /.exec((await row('Distance 10').textContent()) ?? '')?.[1]);
    await pressAt(from);
    await pressAt(to);
    await press(chip.getByRole('button', { name: 'Done' }));
    await expect.poll(metres).toBeLessThan(575);
    const drawing = page.getByRole('button', { name: /^Distance 10 / });
    // Its card is open: it is what was drawn last.
    await press(page.getByText('Along roads', { exact: true }));
    // The tiles hold a road to about a metre, and the way starts where the road is nearest.
    await expect.poll(metres).toBeGreaterThan(915);
    expect(await metres()).toBeLessThan(935);
    await expect(row('Distance 10')).toContainText("along the map's roads");
    await press(page.getByText('Straight', { exact: true }));
    await expect.poll(metres).toBeLessThan(575);

    await press(page.getByRole('button', { name: 'Bend a leg' }));
    const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
    await shell.drag(middle, { x: middle.x, y: middle.y - 60 });
    await expect(row('Distance 10')).toContainText('along the curve');
    expect(await metres()).toBeGreaterThan(580);
    await expectAccessible(page);
    await press(page.getByRole('button', { name: 'Straighten bent legs' }));
    await expect.poll(metres).toBeLessThan(575);

    // With the tool in hand a drag from a point of the chosen drawing moves it, and draws no new line.
    await tool('Distance (D)');
    await press(drawing);
    await shell.drag(to, { x: to.x - 40, y: to.y - 60 });
    await expect.poll(metres).toBeGreaterThan(600);
    await expect(row('Distance 11')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await press(page.getByRole('button', { name: 'Select (V)', exact: true }));
    await press(drawing);

    await page.getByRole('textbox', { name: 'Label' }).fill('Δρόμος');
    await press(page.getByRole('button', { name: 'Italic' }));
    await expect(page.getByRole('button', { name: 'Italic' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.getByRole('slider', { name: 'Size' }).press('ArrowRight');
    await expect(page.getByText('13 px')).toBeVisible();
    await expectAccessible(page);

    await tool('Distance (D)');
    await pressAt(from);
    await press(chip.getByRole('button', { name: 'Fixed angles' }));
    // Six degrees off the grid's west: it goes to 270.
    await pressAt({ x: from.x - 150, y: from.y - 11 });
    await press(chip.getByRole('button', { name: 'Done' }));
    await expect(main).toHaveText(/ m · 270° grid$/);
    if (input !== 'touch') {
      // A point that is moved keeps to them as well, and the map stays where it is.
      const { lonE7, zoomMilli } = await view(map);
      await page.keyboard.press('KeyV');
      await page.keyboard.down('Control');
      await shell.drag({ x: from.x - 150, y: from.y }, { x: from.x - 8, y: from.y - 140 });
      await page.keyboard.up('Control');
      await expect(main).toHaveText(/ m · 000° grid$/);
      expect(await view(map)).toMatchObject({ lonE7, zoomMilli });
    }
  });

  expect(await shell.problems()).toEqual({ violations: [], blocked: [], errors: [] });
  await shell.quit();
});
