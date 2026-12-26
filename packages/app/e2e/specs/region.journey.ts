/**
 * The journey of a planner with two packs side by side (M16): the map shows both as one, a tap on the other says
 * what it is and works in it, a view that the edge cuts off says so and leads on, and the two are joined.
 *
 * @remarks
 * The packs are made in the application from invented heights. The figures of a joined pack are held by the parity
 * tests of `@miltiadis/packs`.
 */
import { join } from 'node:path';
import { expectAccessible } from '../fixtures/accessibility.ts';
import { expect, test } from '../fixtures/app.ts';
import { pressInCard } from '../fixtures/bar.ts';
import { closeGraphicsNotice, drawn, pointOf, showPanel } from '../fixtures/pack.ts';
import { buildPack, writeHeights } from '../fixtures/planner-files.ts';

/** Two grids of about 4 km by 5 km that touch at 24.048 degrees east. */
const GRID = { cellDeg: 0.0003, cols: 160, rows: 160 } as const;
const EAST = { latDeg: 38.024, lonDeg: 24.075 };
/** In the western pack, some 400 m from its edge. */
const NEAR_EDGE = { latDeg: 38.024, lonDeg: 24.043 };

test('region: two packs lie on one map, a view leads over the edge, and they are joined @journey @touch', async ({
  launch,
}) => {
  const shell = await launch();
  const { page, press, pressAt } = shell;
  const folder = join(shell.userData, '..');
  const map = page.getByRole('application', { name: 'Map' });
  const list = page.getByRole('list', { name: 'On the map' });
  const rowOf = (name: string) => list.getByRole('listitem').filter({ hasText: name });

  await test.step('two packs are made, and the map shows both', async () => {
    await showPanel(shell, 'Pack');
    for (const [name, lonDeg] of [
      ['East side', 24.048],
      ['West side', 24],
    ] as const) {
      const path = writeHeights(folder, name.replace(' ', '_'), { ...GRID, corner: [lonDeg, 38] });
      await buildPack(shell, path, name);
    }
    await expect(rowOf('West side')).toContainText('working here');
    await expect(rowOf('East side')).not.toContainText('working here');
    await closeGraphicsNotice(shell);
    const both = await drawn(() => map.screenshot());
    await press(page.getByRole('button', { name: 'Hide East side' }));
    await expect.poll(async () => (await map.screenshot()).equals(both)).toBe(false);
    await press(page.getByRole('button', { name: 'Show East side' }));
    await expectAccessible(page);
  });

  await test.step('a tap on the other pack says what it is, and the planner works there', async () => {
    await press(rowOf('East side').getByRole('button', { name: 'East side', exact: true }));
    const card = page.getByRole('region', { name: 'East side' });
    await expect(card).toContainText('UTM 35');
    await press(card.getByRole('button', { name: 'Zoom to it' }));
    await drawn(() => map.screenshot());
    await press(card.getByRole('button', { name: 'Close' }));
    await pressAt(await pointOf(map, EAST));
    await expectAccessible(page);
    await press(card.getByRole('button', { name: 'Work here' }));
    await expect(rowOf('East side')).toContainText('working here');
    await expect(card).toBeHidden();
    // Back again by the list.
    await press(rowOf('West side').getByRole('button', { name: 'West side', exact: true }));
    await press(
      page.getByRole('region', { name: 'West side' }).getByRole('button', { name: 'Work here' }),
    );
    await expect(rowOf('West side')).toContainText('working here');
  });

  await test.step('a view says what the edge cuts off, and offers the pack beyond', async () => {
    // Without a panel the map has room for the card.
    await press(page.getByRole('button', { name: 'Close the panel' }));
    await pressInCard(shell, 'View', /^Whole map/);
    await drawn(() => map.screenshot());
    await page.keyboard.press('s');
    const viewshed = page.getByRole('region', { name: 'Viewshed', exact: true });
    await pressAt(await pointOf(map, NEAR_EDGE));
    await expect(viewshed).toContainText('Cut off at the edge of West side.');
    await expect(viewshed).toContainText('in the east');
    await expectAccessible(page);
    await press(viewshed.getByRole('button', { name: 'Join with East side…' }));
  });

  await test.step('the two are joined, and the view goes on over the former edge', async () => {
    const dialog = page.getByRole('dialog', { name: 'Join packs' });
    await expect(dialog).toContainText('made again from the original files');
    await expectAccessible(page);
    await dialog.getByRole('textbox', { name: 'Name' }).fill('Both sides');
    await press(dialog.getByRole('button', { name: 'Join', exact: true }));
    await expect(dialog).toContainText('It is in your library', { timeout: 20_000 });
    await expectAccessible(page);
    await press(dialog.getByRole('button', { name: 'Open pack' }));
    await showPanel(shell, 'Pack');
    await expect(rowOf('Both sides')).toContainText('working here');
    await expect(list.getByRole('listitem')).toHaveCount(3);
    await drawn(() => map.screenshot());
  });

  expect(await shell.problems()).toEqual({ violations: [], blocked: [], errors: [] });
});
