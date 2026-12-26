/**
 * The pack-map journey (M1 plan 10.5): a planner opens a terrain pack, the map draws it from the
 * pack's own files, every layer of the terrain can be switched off and on, a damaged pack leaves the
 * open one on the map, and a layer that is switched off stays off at the next start. Last, the pack's
 * files are cut short and main raises a fault: the map says each, with its ways on.
 *
 * @remarks
 * The folder dialog is main's, so the journey answers it in main. What a canvas shows cannot be
 * read, so the journey compares pictures of the map region. That no request leaves the machine is
 * also held by the network log of every start, which `pnpm test:e2e` scans.
 */
import { copyFileSync, cpSync, rmSync, truncateSync } from 'node:fs';
import { join } from 'node:path';
import { expectAccessible } from '../fixtures/accessibility.ts';
import { expect, test } from '../fixtures/app.ts';
import { answerFolder, drawn, openPack, PACK, PACK_NAME, showPanel } from '../fixtures/pack.ts';

/** The switches of the terrain for this pack, which has no imagery. */
const LAYERS = [
  'Hillshade',
  'Contours',
  'Land cover',
  'Roads and tracks',
  'Water',
  'Buildings',
  'Place names',
  'MGRS grid',
];

const NOTHING = { violations: [], blocked: [], errors: [] };

test('pack-map: a terrain pack is drawn offline, its layers switch and a damaged one is refused @journey @touch', async ({
  launch,
}) => {
  const shell = await launch();
  const { page, press } = shell;
  const headerReads: string[] = [];
  const requested: string[] = [];
  page.on('request', (request) => {
    requested.push(request.url());
    // The first 16 KiB of an archive: its header and root directory.
    if (request.headers()['range'] === 'bytes=0-16383') headerReads.push(request.url());
  });
  const terrain = page.getByRole('region', { name: 'Terrain pack' });
  const map = page.getByRole('application', { name: 'Map' });
  // Without the toolbars over it: their rounded corners are smoothed anew after a dialog, by two steps of 255.
  const picture = (): Promise<Buffer> => map.screenshot({ mask: [page.getByRole('toolbar')] });

  // A copy, so that the last step may cut its files short.
  const opened = join(shell.userData, '..', 'opened.tpack');
  cpSync(PACK, opened, { recursive: true });

  await test.step('the planner opens the pack folder from the dialog', async () => {
    const inDialog = async (): Promise<void> => {
      await expect(page.getByRole('dialog', { name: 'Open terrain pack' })).toBeVisible();
      await expectAccessible(page);
    };
    await openPack(shell, inDialog, opened);
  });

  await test.step('the map shows it offline, read by one header of each archive', async () => {
    expect(headerReads.map((url) => url.slice(url.lastIndexOf('/') + 1)).sort()).toEqual([
      'basemap.pmtiles',
      'contours.pmtiles',
      'elevation.pmtiles',
    ]);
    // Every address is one of the application's own.
    expect(requested.filter((url) => !/^(app|blob|data):/.test(url))).toEqual([]);
    await expect(page.getByText('Offline · no network')).toBeVisible();
    await expect(page.getByText('Fictional terrain')).toBeVisible();
    // The pack's line in the status bar.
    await expect(page.getByTitle('Fictional data made by Miltiadis.')).toBeVisible();
    // Names that were written anew stand a fraction of a pixel aside, and the next steps compare pictures.
    await expectAccessible(page, { isOneLanguage: true });
  });

  await test.step('the performance overlay says how long the opening took', async () => {
    const overlay = page.getByRole('region', { name: 'Performance overlay' });
    await page.keyboard.press('Control+Alt+KeyP');
    await expect(overlay).toContainText(/Pack open to full frame[1-9]\d* ms/);
    await page.keyboard.press('Control+Alt+KeyP');
    await expect(overlay).toHaveCount(0);
  });

  await test.step('each layer of the terrain is switched off and on', async () => {
    await showPanel(shell, 'Layers');
    const before = await drawn(picture);
    for (const layer of LAYERS) {
      const toggle = page.getByRole('switch', { name: new RegExp(`^${layer}`) });
      // The row is the target; the switch itself is not to be seen.
      const row = page.getByText(layer, { exact: true });
      await press(row);
      await expect(toggle, layer).not.toBeChecked();
      await expect
        .poll(async () => (await picture()).equals(before), { message: layer, intervals: [100] })
        .toBe(false);
      await press(row);
      await expect(toggle, layer).toBeChecked();
      await expect
        .poll(async () => (await picture()).equals(before), { message: layer, intervals: [100] })
        .toBe(true);
    }
    await expectAccessible(page, { isOneLanguage: true });
  });

  await test.step('a pack with a missing archive is refused and the open one stays', async () => {
    await showPanel(shell, 'Pack');
    const before = await drawn(picture);
    const damaged = join(shell.userData, '..', 'damaged.tpack');
    cpSync(PACK, damaged, { recursive: true });
    rmSync(join(damaged, 'contours.pmtiles'));
    await answerFolder(shell, damaged);
    await press(page.getByRole('button', { name: 'Open terrain pack…' }));
    await press(page.getByRole('button', { name: 'Open folder…' }));
    await expect(page.getByRole('alert')).toContainText('A file that it lists is missing.');
    // The packs are counted, and found by a part of the name in any case.
    const card = page.getByRole('list', { name: 'All packs' }).getByText(PACK_NAME);
    const count = page.getByRole('status').filter({ hasText: / packs?$/ });
    const search = page.getByRole('textbox', { name: 'Search packs' });
    await expect(count).toHaveText(/^[12] packs?$/);
    await search.fill('no such pack');
    await expect(count).toHaveText(/^0 of [12] packs?$/);
    await expect(card).toHaveCount(0);
    await search.fill(PACK_NAME.slice(2).toUpperCase());
    await expect(count).toHaveText(/^[12] of [12] packs?$/);
    await expect(card.first()).toBeVisible();
    // In one language, as above: the map behind is compared next.
    await expectAccessible(page, { isOneLanguage: true });
    await press(page.getByRole('dialog').getByRole('button', { name: 'Close' }));
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(terrain).toContainText(PACK_NAME);
    await expect.poll(async () => (await picture()).equals(before)).toBe(true);
  });

  await test.step('contours are switched off', async () => {
    await showPanel(shell, 'Layers');
    await press(page.getByText('Contours', { exact: true }));
    await expect(page.getByRole('switch', { name: 'Contours' })).not.toBeChecked();
  });

  expect(await shell.problems()).toEqual(NOTHING);
  await shell.quit();

  await test.step('the next start opens the same pack, with contours still off', async () => {
    const next = await launch({ reopensPack: true });
    // The panel that was open last is open again.
    await expect(next.page.getByRole('switch', { name: 'Contours' })).not.toBeChecked();
    await expect(next.page.getByRole('switch', { name: 'Hillshade' })).toBeChecked();
    await showPanel(next, 'Pack');
    await expect(next.page.getByRole('region', { name: 'Terrain pack' })).toContainText(PACK_NAME);
    expect(await next.problems()).toEqual(NOTHING);

    // From here on errors are wanted, so `problems` is not asked again.
    await test.step('files that stop answering are said over the map, until the pack opens again', async () => {
      const title = next.page.getByText('Part of the map cannot be read');
      const again = next.page.getByRole('button', { name: 'Open the pack again' });
      const archives = ['basemap.pmtiles', 'elevation.pmtiles'];
      for (const name of archives) truncateSync(join(opened, name), 0);
      await next.page.getByRole('application', { name: 'Map' }).locator('canvas').focus();
      // The map at rest has read the next level already, so one step may ask nothing more of the files.
      await expect(async () => {
        await next.page.keyboard.press('Minus');
        await expect(title).toBeVisible({ timeout: 2000 });
      }).toPass();
      await expectAccessible(next.page);
      // Still cut short: the dialog says why, and the message stays.
      await next.press(again);
      await expect(next.page.getByRole('dialog').getByRole('alert')).toBeVisible();
      await next.press(next.page.getByRole('dialog').getByRole('button', { name: 'Close' }));
      for (const name of archives) copyFileSync(join(PACK, name), join(opened, name));
      await next.press(again);
      await expect(title).toHaveCount(0);
    });

    await test.step('a fault in main is said over the map, with the diagnostics a press away', async () => {
      await next.app.evaluate(() => {
        setTimeout(() => {
          throw new Error('e2e');
        }, 0);
      });
      // The warning about software graphics is a message too, with a button of the same name.
      const message = next.page
        .getByRole('status')
        .filter({ hasText: 'Something in the background stopped working' });
      await expect(message).toBeVisible();
      await expectAccessible(next.page);
      await next.press(next.page.getByRole('button', { name: 'Open diagnostics' }));
      const dialog = next.page.getByRole('dialog', { name: 'About and diagnostics' });
      await expect(dialog).toBeVisible();
      await next.press(dialog.getByRole('button', { name: 'Close' }));
      await next.press(message.getByRole('button', { name: 'Dismiss' }));
      await expect(message).toHaveCount(0);
    });
    await next.quit();
  });
});
