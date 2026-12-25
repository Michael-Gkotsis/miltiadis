/**
 * The drawing journey (ADR-0074): a planner opens the drawing tools, draws one of each kind by pointer,
 * types a size, gives a line another look and a marker another form, and reads what each drawing says.
 *
 * @remarks
 * Alpha and bravo of the fixture are 1,000 m apart from west to east, so that what is drawn between them
 * has sizes that are known before.
 */
import { expectAccessible } from '../fixtures/accessibility.ts';
import { expect, test } from '../fixtures/app.ts';
import { drawn, LANDMARKS, openPack, pointOf } from '../fixtures/pack.ts';

test('drawings: every kind of line, area and marker, with its look and its size @journey @touch', async ({
  launch,
  input,
}, info) => {
  const shell = await launch();
  const { page, press, pressAt, drag } = shell;
  const map = await openPack(shell);
  const list = page.getByRole('list', { name: 'Measurements' });
  const row = (name: string) => list.getByRole('listitem').filter({ hasText: name });
  const alpha = await pointOf(map, LANDMARKS.alpha);
  const bravo = await pointOf(map, LANDMARKS.bravo);
  const wide = bravo.x - alpha.x;
  /** A place by shares of the way from alpha to bravo, east and south. */
  const at = (east: number, south: number) => ({
    x: alpha.x + east * wide,
    y: alpha.y + south * wide,
  });
  const choose = async (name: string): Promise<void> => {
    await press(page.getByRole('button', { name: 'Draw (X)' }));
    await press(page.getByRole('button', { name, exact: true }));
    await expect(page.getByRole('region', { name: 'Draw' })).toBeHidden();
  };
  const tells = page.getByRole('region', { name: 'What it tells you' });
  const look = async (name: string): Promise<void> => {
    await page.screenshot({ path: info.outputPath(`${name}.png`) });
  };

  await test.step('the card offers the tools, by its button and by its key', async () => {
    await page.keyboard.press('x');
    await expect(page.getByRole('button', { name: 'Line', exact: true })).toBeFocused();
    await expectAccessible(page);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('region', { name: 'Draw' })).toBeHidden();
  });

  await test.step('figures are drawn by one drag and have their size at once', async () => {
    await choose('Circle');
    await drag(alpha, bravo);
    await expect(row('Circle 1')).toContainText(/Radius (999|1000|1001) m/);
    const radius = page.getByRole('textbox', { name: 'Radius in metres' });
    await radius.fill('300');
    await radius.press('Enter');
    // A number that is taken back does not count, though the field is left.
    await radius.fill('77');
    await radius.press('Escape');
    await expect(radius).not.toBeFocused();
    await expect(radius).not.toHaveValue('77');
    // Pi times 300 squared is 282,743; its edge has 96 corners, so it covers a little less.
    await expect(row('Circle 1')).toContainText(/Radius 300 m.*Area 0\.28\d km²/);
    // What the pack says of the ground in it, and of nothing outside it.
    await expect(tells).toContainText(/Heights\d+ m to \d+ m.*On average\d+ m.*Slopes.*Ground.*%/);
    await choose('Rectangle');
    await drag(at(0.4, 0.1), at(0.8, 0.35));
    await expect(row('Rectangle 2')).toContainText(/\d+ m by \d+ m/);
    await choose('Ellipse');
    await drag(at(1.1, 0.3), at(1.3, 0.2));
    await choose('Sector');
    await drag(at(0.2, -0.5), at(0.5, -0.7));
    await expect(row('Sector 4')).toContainText('60° wide');
    await press(tells.getByRole('button', { name: 'What can be seen from it' }));
    const view = page.getByRole('region', { name: 'Viewshed' });
    await expect(view).toBeVisible();
    await look('tells');
    await press(view.getByRole('button', { name: 'Clear the viewshed' }));
    await page.keyboard.press('Escape');
    await choose('Wide arrow');
    await drag(at(0.8, -0.2), at(1.3, -0.6));
    await choose('Corridor');
    await drag(at(-0.4, 0.6), at(0.4, 0.8));
    await expect(row('Corridor 6')).toContainText(/\d+ m wide/);
  });

  await test.step('lines, a stroke by hand, a marker and a note', async () => {
    await choose('Arrow');
    await pressAt(at(0.6, 0.7));
    await pressAt(at(0.9, 0.5));
    await pressAt(at(1.2, 0.8));
    await page.keyboard.press('Enter');
    await expect(row('Arrow 7')).toContainText('2 legs');
    await page.keyboard.press('v');
    await pressAt(at(0.75, 0.6));
    await expect(tells).toContainText(/Heights.*Climb≈.*Steepest.*Ground/);
    await expect(tells.getByRole('button', { name: 'Elevation profile' })).toBeVisible();
    await look('tells-line');
    await choose('Freehand (Q)');
    await drag(at(-0.4, -0.6), at(-0.1, -0.3));
    await expect(row('Freehand 8')).toBeVisible();
    await choose('Marker (M)');
    await pressAt(at(-0.3, 0.1));
    await expect(row('Marker 9')).toBeVisible();
    await press(page.getByText('Star', { exact: true }));
    await choose('Note');
    await pressAt(at(0.5, -0.1));
    await pressAt(at(0.55, -0.3));
    await page.keyboard.type('Bridge: check width before the trucks');
    await page.keyboard.press('Enter');
    await look('all');
  });

  await test.step('whole drawings are dragged, copied, changed together, undone and redone', async () => {
    const arrow = row('Arrow 7');
    const undo = page.getByRole('button', { name: 'Undo', exact: true });
    // Tapped on its line it is chosen, and a drag from there takes the whole of it along.
    await page.keyboard.press('v');
    await pressAt(at(0.75, 0.6));
    // Chosen and drawn as such: a finger that rests while the map is busy is a long press.
    await expect(arrow.getByRole('button', { name: 'Duplicate' })).toBeVisible();
    await page.evaluate(
      () =>
        new Promise((resolve) => {
          requestIdleCallback(resolve);
        }),
    );
    // Its climb is another there, and its length the same.
    const lengthOf = async () => /[\d,]+ m · 2 legs/.exec((await arrow.textContent()) ?? '')?.[0];
    const before = await lengthOf();
    expect(before).toBeDefined();
    await drag(at(0.75, 0.6), at(0.75, 0.7));
    await look('moved');
    await expect(undo).toBeEnabled();
    expect(await lengthOf()).toBe(before);
    if (input === 'mouse') {
      // Let go of by key it goes back, whatever the hand still does.
      const heights = /Heights\d+ m to \d+ m/.exec((await arrow.textContent()) ?? '')?.[0] ?? '-';
      await page.mouse.move(at(0.75, 0.7).x, at(0.75, 0.7).y);
      await page.mouse.down();
      await page.mouse.move(at(0.9, 0.9).x, at(0.9, 0.9).y, { steps: 4 });
      await page.keyboard.press('Escape');
      await page.mouse.move(at(1, 0.9).x, at(1, 0.9).y, { steps: 4 });
      await page.mouse.up();
      await pressAt(at(0.75, 0.7));
      await expect(arrow).toContainText(heights);
      await expect(tells).toContainText('Read every');
    }
    // Named by keys, one drawing keeps its field until the name is whole.
    await press(arrow.getByRole('button', { name: 'More' }));
    const name = arrow.getByRole('textbox', { name: 'Group name' });
    await name.pressSequentially('Recce');
    await name.press('Enter');
    await expect(list.getByRole('list', { name: 'Recce' })).toContainText('Arrow 7');
    await press(undo);
    await expect(list.getByRole('list', { name: 'Recce' })).toBeHidden();
    await press(arrow.getByRole('button', { name: 'Duplicate' }));
    await expect(row('Arrow 11')).toBeVisible();
    await page.keyboard.press('Control+z');
    await expect(row('Arrow 11')).toBeHidden();
    await page.keyboard.press('Control+y');
    await expect(row('Arrow 11')).toBeVisible();

    await press(page.getByRole('button', { name: 'Choose several' }));
    await pressAt(at(0.75, 0.7));
    await pressAt(at(0.6, 0.1));
    const together = page.getByRole('region', { name: 'Drawings chosen together' });
    await expect(together).toContainText('2 drawings chosen');
    await press(together.getByRole('button', { name: 'More' }));
    await expectAccessible(page);
    await look('several');
    const group = together.getByRole('textbox', { name: 'Group name' });
    await group.pressSequentially('Crossing');
    await group.press('Enter');
    await expect(list.getByRole('list', { name: 'Crossing' })).toBeVisible();
    await press(together.getByRole('button', { name: 'Lock' }));
    await page.keyboard.press('Escape');
    await page.keyboard.press('Delete');
    await expect(list.getByRole('list', { name: 'Crossing' })).toBeVisible();
    await look('group');
  });

  await test.step('the map and the drawings on it follow the look, and come back as they were', async () => {
    const spot = ({ x, y }: { x: number; y: number }) =>
      drawn(() => page.screenshot({ clip: { x: x - 3, y: y - 3, width: 6, height: 6 } }));
    const [ground, marker] = [at(-0.15, 0.1), at(-0.3, 0.1)];
    const choose = async (name: string): Promise<void> => {
      await press(page.getByRole('button', { name: 'Display' }));
      await press(page.getByText(name, { exact: true }));
      await expect(page.getByRole('radio', { name })).toBeChecked();
      await page.keyboard.press('Escape');
    };
    const before = [await spot(ground), await spot(marker)] as const;
    await choose('Night');
    await expect.poll(async () => (await spot(ground)).equals(before[0])).toBe(false);
    await expect.poll(async () => (await spot(marker)).equals(before[1])).toBe(false);
    await expectAccessible(page);
    await look('night');
    await choose('Dark');
    await expect.poll(async () => (await spot(ground)).equals(before[0])).toBe(true);
    await expect.poll(async () => (await spot(marker)).equals(before[1])).toBe(true);
  });

  expect(await shell.problems()).toEqual({ violations: [], blocked: [], errors: [] });
  await shell.quit();
});
