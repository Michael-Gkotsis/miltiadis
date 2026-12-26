/**
 * The journey of a planner whose files cover more than one pack can hold (M16 plan T13 to T16): the area is cut
 * into packs across a border of zones, the build is stopped and gone on with, and the area opens as one map.
 *
 * @remarks
 * A strip of invented heights, so that two packs of over 100 km together are small. Which packs an area needs and
 * that their heights meet is held by the tests of `@miltiadis/packs`.
 */
import { join } from 'node:path';
import { expectAccessible } from '../fixtures/accessibility.ts';
import { expect, test } from '../fixtures/app.ts';
import { drawn, showPanel } from '../fixtures/pack.ts';
import { dropFiles, writeHeights } from '../fixtures/planner-files.ts';

/** About 110 km by 3 km, over the border of zones 34 and 35 at 24 degrees east. */
const STRIP = { corner: [23.4, 38], cellDeg: 0.001, cols: 1260, rows: 30 } as const;

test('large-area: an area over two zones is built as several packs that open as one map @journey @touch', async ({
  launch,
}) => {
  const shell = await launch();
  const { page, press } = shell;
  const dialog = page.getByRole('dialog', { name: 'New pack from files' });

  await test.step('the window says into how many packs the area is cut', async () => {
    await dropFiles(page, [writeHeights(join(shell.userData, '..'), 'long_strip', STRIP)]);
    await press(dialog.getByRole('button', { name: 'Next' }));
    await dialog.getByRole('textbox', { name: 'Name' }).fill('Long strip');
    await dialog.getByText('Smaller', { exact: true }).click();
    await expect(dialog).toContainText('cut along the blue lines');
    await expect(dialog).toContainText('A calculation works in one pack at a time.');
    await expectAccessible(page);
  });

  await test.step('the build is stopped after its first pack, and that pack is kept', async () => {
    await press(dialog.getByRole('button', { name: /^Build \d+ packs/ }));
    await expect(dialog).toContainText(/Pack 2 of \d/, { timeout: 30_000 });
    // In one language: the second pack is soon finished, and the build is to be stopped before.
    await expectAccessible(page, { isOneLanguage: true });
    await press(dialog.getByRole('button', { name: 'Stop building' }));
    await press(dialog.getByRole('button', { name: 'Back' }));
    await press(dialog.getByRole('button', { name: 'Cancel' }));
  });

  await test.step('it goes on without the first pack, and the area is on the map', async () => {
    await showPanel(shell, 'Pack');
    await press(page.getByRole('button', { name: 'New pack from files…' }));
    await expect(dialog).toContainText('Large areas that are not finished');
    await expectAccessible(page);
    await press(dialog.getByRole('button', { name: 'Go on… Long strip' }));
    await expect(dialog).toContainText(/1 of \d packs are finished and stay/);
    await press(dialog.getByRole('button', { name: /^Build/ }));
    const open = dialog.getByRole('button', { name: 'Open area' });
    await expect(open).toBeVisible({ timeout: 40_000 });
    await press(open);
    const list = page.getByRole('list', { name: 'On the map' });
    await expect(list).toContainText('working here');
    await expect(list).toContainText('for orientation');
    await drawn(() => page.getByRole('application', { name: 'Map' }).screenshot());
    await expectAccessible(page);
  });

  expect(await shell.problems()).toEqual({ violations: [], blocked: [], errors: [] });
});
