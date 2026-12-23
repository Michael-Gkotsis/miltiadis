/**
 * The pack-map journey (M1 plan 10): a planner opens a terrain pack, the map draws it from the
 * pack's own files, and a layer that is switched off stays off at the next start.
 *
 * @remarks
 * The folder dialog is main's, so the journey answers it in main. What a canvas shows cannot be
 * read, so the journey compares pictures of the map region.
 */
import { fileURLToPath } from 'node:url';
import type { Locator } from '@playwright/test';
import { expectAccessible } from '../fixtures/accessibility.ts';
import { expect, test } from '../fixtures/app.ts';

const PACK = fileURLToPath(new URL('../fixtures/packs/fixture-tiny.tpack', import.meta.url));

/** A picture of the map once two pictures in a row are the same: every tile is in. */
async function drawn(map: Locator): Promise<Buffer> {
  let last = await map.screenshot();
  await expect
    .poll(
      async () => {
        const next = await map.screenshot();
        const isSame = next.equals(last);
        last = next;
        return isSame;
      },
      { intervals: [500] },
    )
    .toBe(true);
  return last;
}

test('pack-map: a terrain pack is drawn offline and a hidden layer stays hidden @journey @touch', async ({
  launch,
}) => {
  const shell = await launch();
  const { page, press } = shell;
  await shell.app.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = () => Promise.resolve({ canceled: false, filePaths: [folder] });
  }, PACK);
  const headerReads: string[] = [];
  page.on('request', (request) => {
    // The first 16 KiB of an archive: its header and root directory.
    if (request.headers()['range'] === 'bytes=0-16383') headerReads.push(request.url());
  });
  const map = page.getByRole('application', { name: 'Map' });
  const contours = page.getByRole('switch', { name: 'Contours' });

  await test.step('the planner opens the pack folder', async () => {
    await press(page.getByRole('button', { name: 'Open terrain pack…' }));
    await press(page.getByRole('button', { name: 'Open folder…' }));
    await expect(page.getByRole('region', { name: 'Terrain pack' })).toContainText(
      'Fixture tiny (fictional)',
    );
  });

  await test.step('the map shows it, read by one header of each archive', async () => {
    // The view comes to the pack, from the empty map's zoom.
    await expect
      .poll(async () => Number(await map.getAttribute('data-zoom-milli')))
      .toBeGreaterThan(12_000);
    await drawn(map);
    expect(headerReads.map((url) => url.slice(url.lastIndexOf('/') + 1)).sort()).toEqual([
      'basemap.pmtiles',
      'contours.pmtiles',
      'elevation.pmtiles',
    ]);
    await expectAccessible(page);
  });

  await test.step('contours are switched off', async () => {
    const before = await drawn(map);
    // The row is the target; the switch itself is not to be seen.
    await press(page.getByText('Contours', { exact: true }));
    await expect(contours).not.toBeChecked();
    await expect.poll(async () => (await map.screenshot()).equals(before)).toBe(false);
  });

  expect(await shell.problems()).toEqual({ violations: [], blocked: [], errors: [] });
  await shell.quit();

  await test.step('the next start opens the same pack, with contours still off', async () => {
    const next = await launch({ reopensPack: true });
    await expect(next.page.getByRole('region', { name: 'Terrain pack' })).toContainText(
      'Fixture tiny (fictional)',
    );
    await expect(next.page.getByRole('switch', { name: 'Contours' })).not.toBeChecked();
    await expect(next.page.getByRole('switch', { name: 'Hillshade' })).toBeChecked();
    expect(await next.problems()).toEqual({ violations: [], blocked: [], errors: [] });
    await next.quit();
  });
});
