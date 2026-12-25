/**
 * The positions journey (M1 plan 10.5): a planner reads the reference of a place, copies it from the
 * menu of that place, goes to a typed one, and does the same in ED50 and in the Greek Grid TM87.
 *
 * @remarks
 * The expected references are not computed by the application's code. Those of WGS 84 are the
 * fixture's landmarks; those of ED50 and TM87 were computed once with PROJ 9.8.1 by the pipelines of
 * `packages/tools/src/geo-data/gen-crs-reference.py` (EPSG:1133 into EPSG:23035, EPSG:1272 into
 * EPSG:2100). PROJ gives, in metres: gamma in ED50 zone 35 238148.183 4210208.350 and in TM87
 * 501373.066 4205542.924; bravo 237058.935 4210411.186 and 500278.774 4205710.384. An MGRS
 * reference names the cell of the point, so it is truncated; TM87 is rounded.
 */
import type { Locator } from '@playwright/test';
import { expectAccessible } from '../fixtures/accessibility.ts';
import { expect, test } from '../fixtures/app.ts';
import { drawn, LANDMARKS, openPack, pointOf, showPanel, type Place } from '../fixtures/pack.ts';
import type { Point } from '../fixtures/touch.ts';
import { view } from '../fixtures/view.ts';

const WGS84_GAMMA = '35S KC 38102 10029';
const LONG_PRESS_HELD_MS = 600;
/** About 2 m of latitude and longitude, in degrees times ten million. */
const NEAR_E7 = 200;

/** The systems that are not WGS 84, and what each makes of the same places. */
const SYSTEMS = [
  {
    system: 'ED50',
    choice: 'ED50 MGRS',
    grid: 'ED50, 100 m to 100 km apart, by zoom',
    gamma: '35S KC 38148 10208',
    copy: 'Copy MGRS (ED50)',
    clipboard: '35S KC 38148 10208 (ED50)',
    typed: '35S KC 37058 10411',
    goesTo: LANDMARKS.bravo,
  },
  {
    system: 'TM87',
    choice: 'Greek Grid TM87 (ΕΓΣΑ87)',
    grid: 'TM87, 100 m to 100 km apart, by zoom',
    gamma: 'E 501373 N 4205543',
    copy: 'Copy TM87 coordinates',
    clipboard: 'E 501373 N 4205543 (TM87)',
    typed: 'E 501373 N 4205543',
    goesTo: LANDMARKS.gamma,
  },
] as const;

/** Waits until the view is centred on `place`. */
async function expectCentre(map: Locator, { latDeg, lonDeg }: Place): Promise<void> {
  await expect
    .poll(async () => {
      const { latE7, lonE7 } = await view(map);
      return Math.max(Math.abs(latE7 - latDeg * 1e7), Math.abs(lonE7 - lonDeg * 1e7));
    })
    .toBeLessThan(NEAR_E7);
}

test('positions: references are read, copied and gone to, in WGS 84, ED50 and TM87 @journey @touch', async ({
  launch,
  input,
}) => {
  const shell = await launch();
  const { page, press, pressAt } = shell;
  const map = await openPack(shell);
  const readout = page.locator('[data-readout]');
  const menu = page.getByRole('menu');

  /** The pointer rests on a place; a finger taps it, and the readout keeps the place. */
  const pointAt = async (at: Point): Promise<void> => {
    if (input === 'touch') await pressAt(at);
    else await page.mouse.move(at.x, at.y);
  };
  /** A right click, or a press of a finger that stays. */
  const openMenu = async (at: Point): Promise<void> => {
    if (input === 'touch') await shell.touch().longPress(at, LONG_PRESS_HELD_MS);
    else await page.mouse.click(at.x, at.y, { button: 'right' });
    await expect(menu).toBeVisible();
  };
  const clipboard = (): Promise<string> =>
    shell.app.evaluate(({ clipboard: system }) => system.readText());
  const goTo = async (text: string): Promise<void> => {
    await press(page.getByRole('button', { name: /^Go to a place or a position/ }));
    await page.getByRole('textbox', { name: 'Place or position' }).fill(text);
    await press(page.getByRole('button', { name: 'Go', exact: true }));
    await expect(page.getByRole('textbox', { name: 'Place or position' })).toBeHidden();
  };

  await test.step('a landmark reads its reference, east of 24 E in zone 35', async () => {
    await pointAt(await pointOf(map, LANDMARKS.alpha));
    // Alpha lies on a corner of 1 m cells, so its last two digits are not asked for; gamma is exact.
    await expect(readout).toHaveText(/^34S GH 628\d\d 102\d\d$/);
    await pointAt(await pointOf(map, LANDMARKS.gamma));
    await expect(readout).toHaveText(WGS84_GAMMA);
    await expectAccessible(page);
  });

  await test.step('a moving finger or a drag opens no menu', async () => {
    const from = await pointOf(map, LANDMARKS.alpha);
    const to = { x: from.x + 40, y: from.y + 60 };
    const before = await view(map);
    // Longer on the way than a long press takes.
    if (input === 'touch') await shell.touch().drag(from, to, { steps: 10, stepMs: 70 });
    else await shell.drag(from, to);
    await expect.poll(async () => (await view(map)).lonE7).toBeLessThan(before.lonE7);
    await expect(menu).toHaveCount(0);
  });

  await test.step('the menu of a place has large items and copies its reference and its degrees', async () => {
    await shell.app.evaluate(({ clipboard: system }) => {
      system.clear();
    });
    await openMenu(await pointOf(map, LANDMARKS.gamma));
    const items = menu.getByRole('menuitem');
    await expect(items).toHaveText([
      'Copy MGRS',
      /^Copy latitude and longitude 38\.\d{5}, 2\d\.\d{5} \(WGS 84\)$/,
      'Line of sight from here',
      'Viewshed from here',
      'Count heights from here',
      'Measure from here',
      'Range rings here',
      'Centre here',
      'Signs of the map Shift + E',
    ]);
    for (const item of await items.all()) {
      const box = await item.boundingBox();
      expect.soft(box?.width).toBeGreaterThanOrEqual(44);
      expect.soft(box?.height).toBeGreaterThanOrEqual(44);
    }
    await expectAccessible(page);
    await press(menu.getByRole('menuitem', { name: 'Copy MGRS' }));
    await expect.poll(clipboard).toBe(`${WGS84_GAMMA} (WGS 84)`);
    await expect(page.getByText(`Copied ${WGS84_GAMMA} (WGS 84)`)).toBeVisible();
  });

  await test.step('a typed reference centres the map on its cell', async () => {
    await press(page.getByRole('button', { name: /^Go to a place or a position/ }));
    // By touch a popover with a field is transparent for a moment after it opens, while room is made
    // for a keyboard: its checks wait until it is shown.
    await expect(page.getByRole('dialog', { name: 'Go to a place or a position' })).toHaveCSS(
      'opacity',
      '1',
    );
    await expectAccessible(page);
    await page.keyboard.press('Escape');
    await goTo(LANDMARKS.bravo.mgrs);
    await expectCentre(map, LANDMARKS.bravo);
    await goTo(LANDMARKS.gamma.mgrs);
    await expectCentre(map, LANDMARKS.gamma);
  });

  await test.step('a place is found by its name, written without its accent', async () => {
    const before = await view(map);
    await press(page.getByRole('button', { name: /^Go to a place or a position/ }));
    await page.getByRole('textbox', { name: 'Place or position' }).fill('πλαστοχ');
    const found = page.getByRole('list', { name: 'Places found' }).getByRole('button');
    await expect(found).toHaveText(/^Plastochori\s*Village · [\d.]+ km [NESW]+$/);
    await expectAccessible(page);
    await press(found);
    await expect(found).toHaveCount(0);
    await expect.poll(async () => (await view(map)).latE7).not.toBe(before.latE7);
    await goTo(LANDMARKS.gamma.mgrs);
    await expectCentre(map, LANDMARKS.gamma);
  });

  await test.step('a leg by numbers; one drawing is hidden, removed and brought back', async () => {
    await openMenu(await pointOf(map, LANDMARKS.gamma));
    await press(menu.getByRole('menuitem', { name: 'Measure from here' }));
    await press(page.getByRole('button', { name: 'By numbers' }));
    await page.getByRole('textbox', { name: 'Bearing, from grid north' }).fill('60');
    await page.getByRole('textbox', { name: 'Length, metres' }).fill('250');
    await expectAccessible(page);
    await page.keyboard.press('Enter');
    await press(page.getByRole('button', { name: /^Done/ }));
    const row = page.getByRole('listitem').filter({ hasText: 'Distance 1' });
    await expect(row).toContainText('250 m · 060° grid');
    await press(row.getByRole('button', { name: /^Hide/ }));
    await expect(row).toContainText('not shown');
    await press(row.getByRole('button', { name: /^Show/ }));
    await press(row.getByRole('button', { name: /^More for/ }));
    await press(page.getByRole('menuitem', { name: 'Remove' }));
    await expect(row).toHaveCount(0);
    await page.keyboard.press('Control+z');
    await expect(row).toContainText('250 m · 060° grid');
    await press(row.getByRole('button', { name: /^More for/ }));
    await press(page.getByRole('menuitem', { name: 'Remove' }));
    await page.keyboard.press('Escape');
  });

  for (const { system, choice, grid, gamma, copy, clipboard: copied, typed, goesTo } of SYSTEMS) {
    await test.step(`${system}: the grid, the readout, the clipboard and go-to`, async () => {
      const box = await map.boundingBox();
      if (box === null) throw new Error('e2e: the map has no box');
      // The lower part of the map: clear of the messages at its top.
      const clip = {
        x: box.x,
        y: box.y + box.height / 2,
        width: box.width,
        height: box.height / 3,
      };
      await showPanel(shell, 'Layers');
      const picture = (): Promise<Buffer> => page.screenshot({ clip });
      const before = await drawn(picture);

      await press(page.getByRole('button', { name: /^Coordinate reference system/ }));
      await expect(page.getByRole('dialog', { name: 'Coordinate reference system' })).toBeVisible();
      await expectAccessible(page);
      await press(page.getByText(choice, { exact: true }));
      await page.keyboard.press('Escape');
      await expect(page.getByRole('radio')).toHaveCount(0);
      // Its grid takes the place of the earlier one, and the panel Layers names it.
      await expect(page.getByText(grid)).toBeVisible();
      await expect.poll(async () => (await picture()).equals(before)).toBe(false);
      await expect(
        page.getByRole('button', { name: `Coordinate reference system: ${system}` }),
      ).toBeVisible();
      await expect(page.getByRole('button', { name: `Bearings: ${system} grid` })).toBeVisible();

      const at = await pointOf(map, LANDMARKS.gamma);
      await pointAt(at);
      await expect(readout).toHaveText(gamma);
      await openMenu(at);
      await press(menu.getByRole('menuitem', { name: copy }));
      await expect.poll(clipboard).toBe(copied);

      await goTo(typed);
      await expectCentre(map, goesTo);
      await expectAccessible(page);
    });
  }

  expect(await shell.problems()).toEqual({ violations: [], blocked: [], errors: [] });
  await shell.quit();
});
