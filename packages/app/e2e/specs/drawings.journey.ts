/**
 * The drawing journey (ADR-0074): a planner opens the drawing tools, draws one of each kind by pointer,
 * types a size, gives a line another look and a marker another form, reads what each drawing says, and saves
 * the map as a picture whose drawings can still be changed.
 *
 * @remarks
 * Alpha and bravo of the fixture are 1,000 m apart from west to east, so that what is drawn between them
 * has sizes that are known before.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { expectAccessible } from '../fixtures/accessibility.ts';
import { expect, test } from '../fixtures/app.ts';
import { drawn, LANDMARKS, openPack, pointOf, showPanel } from '../fixtures/pack.ts';

/** Longer than the press that opens the menu of a place. */
const LONG_PRESS_HELD_MS = 600;

/** The share of the dots of the picture at `address` that are solid, and that ground can be seen through. */
function dotsOf(page: Page, address: string): Promise<{ solid: number; tinted: number }> {
  return page.evaluate(
    async (base64) => {
      const bytes = Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));
      const picture = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
      const context = new OffscreenCanvas(picture.width, picture.height).getContext('2d');
      if (context === null) throw new Error('no canvas');
      context.drawImage(picture, 0, 0);
      const { data } = context.getImageData(0, 0, picture.width, picture.height);
      let [solid, tinted] = [0, 0];
      for (let i = 3; i < data.length; i += 4) {
        const alpha = data[i] ?? 0;
        if (alpha > 230) solid += 1;
        else if (alpha > 25) tinted += 1;
      }
      const all = data.length / 4;
      return { solid: solid / all, tinted: tinted / all };
    },
    address.replace(/^data:image\/png;base64,/, ''),
  );
}

test('drawings: every kind of line, area and marker, with its look and its size @journey @touch', async ({
  launch,
  input,
}, info) => {
  const shell = await launch();
  const { page, press, pressAt, drag } = shell;
  const map = await openPack(shell);
  const list = page.getByRole('group', { name: 'Everything drawn and kept on the map' });
  const chosen = page.getByRole('region', { name: 'The chosen drawing' });
  const inGroup = (name: string) => list.getByRole('list', { name });
  /** An item of the menu of a row or a group. */
  const more = async (name: string, item: string): Promise<void> => {
    await press(list.getByRole('button', { name: `More for ${name}`, exact: true }));
    // A key that does the same is part of the name.
    await press(
      page.getByRole('menuitem', { name: new RegExp(`^${item}( (Ctrl|Alt|Delete).*)?$`) }),
    );
  };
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
    await expect(page.getByRole('region', { name: 'Draw', exact: true })).toBeHidden();
  };
  const tells = page.getByRole('region', { name: 'What it tells you' });
  const look = async (name: string): Promise<void> => {
    await page.screenshot({ path: info.outputPath(`${name}.png`) });
  };

  await test.step('the card offers the tools, by its button and by its key', async () => {
    await page.keyboard.press('x');
    await expect(page.getByRole('button', { name: 'Line', exact: true })).toBeFocused();
    await expectAccessible(page);
    // The letter in its corner takes a tool: `L` here is the line, whatever `L` does on the map.
    await page.keyboard.press('l');
    await expect(page.getByRole('region', { name: 'Draw', exact: true })).toBeHidden();
    await expect(page.getByRole('button', { name: 'Draw (X)' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.keyboard.press('v');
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
    const undo = page.getByRole('button', { name: /^Undo/ });
    // Tapped on its line it is chosen, and a drag from there takes the whole of it along.
    await page.keyboard.press('v');
    await pressAt(at(0.75, 0.6));
    // Chosen and drawn as such: a finger that rests while the map is busy is a long press.
    await expect(chosen).toContainText('Arrow 7');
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
      const heights = /Heights\d+ m to \d+ m/.exec((await tells.textContent()) ?? '')?.[0] ?? '-';
      await page.mouse.move(at(0.75, 0.7).x, at(0.75, 0.7).y);
      await page.mouse.down();
      await page.mouse.move(at(0.9, 0.9).x, at(0.9, 0.9).y, { steps: 4 });
      await page.keyboard.press('Escape');
      await page.mouse.move(at(1, 0.9).x, at(1, 0.9).y, { steps: 4 });
      await page.mouse.up();
      await pressAt(at(0.75, 0.7));
      await expect(tells).toContainText(heights);
      await expect(tells).toContainText('Read every');
    }
    await more('Arrow 7', 'Duplicate');
    await expect(row('Arrow 11')).toBeVisible();
    await page.keyboard.press('Control+z');
    await expect(row('Arrow 11')).toBeHidden();
    await page.keyboard.press('Control+y');
    await expect(row('Arrow 11')).toBeVisible();
  });

  await test.step('drawings are put in groups, which are named, hidden, locked and taken apart', async () => {
    const undo = page.getByRole('button', { name: /^Undo/ });
    await press(page.getByRole('button', { name: 'New group' }));
    // The name is asked for in the header itself, and is chosen whole so that typing takes its place.
    await expect(list.getByRole('textbox')).toBeFocused();
    await page.keyboard.type('Recce');
    await page.keyboard.press('Enter');
    await more('Arrow 7', 'Move to a group…');
    await press(page.getByRole('menuitem', { name: 'Recce' }));
    await expect(inGroup('Recce')).toContainText('Arrow 7');
    await press(undo);
    await expect(inGroup('Recce')).toBeHidden();

    await page.keyboard.press('Escape');
    await press(page.getByRole('button', { name: 'Choose several' }));
    await pressAt(at(0.75, 0.7));
    await pressAt(at(0.6, 0.1));
    const together = page.getByRole('region', { name: 'Chosen together' });
    await expect(together).toContainText('2 chosen');
    await press(together.getByRole('button', { name: 'Look…' }));
    await expectAccessible(page);
    await look('several');
    await press(together.getByRole('button', { name: 'Make a group' }));
    await expect(list.getByRole('textbox')).toBeFocused();
    await page.keyboard.type('Crossing');
    await page.keyboard.press('Enter');
    await expect(inGroup('Crossing').getByRole('listitem')).toHaveCount(2);

    if (input === 'mouse') {
      // Dragged by its row into the group.
      const [from, to] = await Promise.all([
        row('Circle 1').boundingBox(),
        inGroup('Crossing').boundingBox(),
      ]);
      if (from === null || to === null) throw new Error('a row or its group is not in sight');
      await drag({ x: from.x + 80, y: from.y + 20 }, { x: to.x + 80, y: to.y + 60 });
      await expect(inGroup('Crossing').getByRole('listitem')).toHaveCount(3);
      await press(undo);
      await expect(inGroup('Crossing').getByRole('listitem')).toHaveCount(2);
    }
    await press(list.getByRole('button', { name: 'Hide Crossing', exact: true }));
    await expect(list.getByRole('button', { name: 'Show Crossing', exact: true })).toBeVisible();
    await press(list.getByRole('button', { name: 'Show Crossing', exact: true }));
    // From the map: one alone, and the rest again.
    const menuAt = (place: { x: number; y: number }) =>
      input === 'touch'
        ? shell.touch().longPress(place, LONG_PRESS_HELD_MS)
        : page.mouse.click(place.x, place.y, { button: 'right' });
    await menuAt(at(0.75, 0.7));
    await look('menu');
    await press(page.getByRole('menuitem', { name: 'Show only this' }));
    await expect(row('Circle 1')).toContainText('not shown');
    await press(page.getByRole('button', { name: 'Show the rest again' }));
    await expect(row('Circle 1')).not.toContainText('not shown');
    await more('Crossing', 'Lock');
    await more('Crossing', 'Choose all in it');
    await page.keyboard.press('Delete');
    await expect(inGroup('Crossing').getByRole('listitem')).toHaveCount(2);
    await look('group');
    await more('Crossing', 'Unlock');
    await more('Crossing', 'Take apart, keep the drawings');
    await expect(inGroup('Crossing')).toBeHidden();

    // The same by key, from the closed panel; the ground stays where it was.
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+b');
    await expect(list).toBeHidden();
    // The map takes its new size in the frame after the panel is gone.
    await page.evaluate(
      () =>
        new Promise((done) => {
          requestAnimationFrame(() => requestAnimationFrame(done));
        }),
    );
    await pressAt(at(0.75, 0.7));
    await page.keyboard.press('Control+g');
    await expect(list.getByRole('textbox')).toBeFocused();
    await page.keyboard.type('Way in');
    await page.keyboard.press('Enter');
    await expect(inGroup('Way in')).toContainText('Arrow 7');
    await page.keyboard.press('Control+Shift+x');
    await expect(row('Circle 1')).toContainText('not shown');
    await page.keyboard.press('Control+Shift+h');
    await expect(row('Circle 1')).not.toContainText('not shown');
    await page.keyboard.press('Control+h');
    await expect(row('Arrow 7')).toContainText('not shown');
    await page.keyboard.press('Control+Shift+h');
    await expect(row('Arrow 7')).not.toContainText('not shown');
    await look('keys');

    // Copied, pasted and cut by key; a key that can do nothing says why.
    const wayIn = inGroup('Way in').getByRole('listitem');
    const said = page.locator('[data-said]');
    await pressAt(at(0.75, 0.7));
    await expect(chosen).toContainText('Arrow 7');
    await page.keyboard.press('Control+c');
    await expect(said).toHaveText('1 drawing copied');
    await page.keyboard.press('Control+v');
    await expect(wayIn).toHaveCount(2);
    await page.keyboard.press('Control+x');
    await expect(wayIn).toHaveCount(1);
    await page.keyboard.press('Alt+c');
    await expect(said).toHaveText('Choose a drawing first');
    await page.keyboard.press('Control+z');
    await expect(wayIn).toHaveCount(2);
    await page.keyboard.press('Control+z');

    await page.keyboard.press('Control+2');
    await expect(list).toBeHidden();
    await page.keyboard.press('Control+Shift+f');
    await expect(page.getByRole('textbox', { name: 'Find a drawing' })).toBeFocused();
    await page.keyboard.type('sector');
    await expect(list.getByRole('listitem')).toHaveCount(1);
    // The next step compares pictures, for which the map has to stand still.
    await expectAccessible(page, { isOneLanguage: true });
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
    // By key the next look comes: Day after Night, then Dark.
    await page.keyboard.press('Shift+Y');
    await page.keyboard.press('Shift+Y');
    await expect.poll(async () => (await spot(ground)).equals(before[0])).toBe(true);
    await expect.poll(async () => (await spot(marker)).equals(before[1])).toBe(true);
  });

  await test.step('in an SVG picture the names lie over the lines, and the slopes only under them', async () => {
    const target = join(shell.userData, '..', 'drawings.svg');
    await shell.app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = () => Promise.resolve({ canceled: false, filePath });
    }, target);
    await showPanel(shell, 'Layers');
    await page.getByRole('switch', { name: 'Slope' }).click({ force: true });
    await expect(page.getByRole('list', { name: 'Classes of slope' })).toBeVisible();
    const bar = page.getByRole('region', { name: 'Project bar' });
    await press(bar.getByRole('button', { name: 'Export' }));
    await press(page.getByRole('menuitem', { name: /PNG or SVG/ }));
    const window = page.getByRole('dialog', { name: 'Save a picture of the map' });
    await press(window.getByText('1920 × 1080'));
    await press(window.getByText('SVG', { exact: true }));
    await press(window.getByRole('button', { name: 'Save picture' }));
    await expect.poll(() => existsSync(target), { timeout: 20_000 }).toBe(true);
    const picture = readFileSync(target, 'utf8');
    const places = ['ground', 'map-measure-casing', 'map-names', 'map-measure-label'].map((id) =>
      picture.indexOf(`id="${id}"`),
    );
    expect(places).not.toContain(-1);
    expect(places).toEqual([...places].sort((a, b) => a - b));
    const names = /id="map-names" href="([^"]+)"/.exec(picture)?.[1] ?? '';
    const { solid, tinted } = await dotsOf(page, names);
    expect(solid).toBeGreaterThan(0);
    // The edges of the letters; the colours of the slopes would be on a tenth of the dots.
    expect(tinted).toBeLessThan(0.02);
  });

  expect(await shell.problems()).toEqual({ violations: [], blocked: [], errors: [] });
  await shell.quit();
});
