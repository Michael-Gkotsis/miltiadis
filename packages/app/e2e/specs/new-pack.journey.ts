/**
 * The journey of a planner who makes a pack from their own files (M2 plan 1.6, T26): files are dropped on
 * the window, the area is pulled, the pack builds behind the closed dialog and opens on the map.
 *
 * @remarks
 * The files are written here: invented heights as a text grid and one road. The programs that read them
 * are those inside the package.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expectAccessible } from '../fixtures/accessibility.ts';
import { expect, test } from '../fixtures/app.ts';
import { drawn } from '../fixtures/pack.ts';

/** Cells of the grid along each side: 0.0003 degrees each, about 4 km by 5 km in all. */
const SIDE = 160;

/** Hills of up to 300 m as an ESRI text grid in WGS 84 degrees. */
function heights(): string {
  const rows = Array.from({ length: SIDE }, (_, y) =>
    Array.from({ length: SIDE }, (_, x) =>
      (150 + 100 * Math.sin(x / 12) + 50 * Math.cos(y / 9)).toFixed(1),
    ).join(' '),
  );
  const head = [
    `ncols ${String(SIDE)}`,
    `nrows ${String(SIDE)}`,
    'xllcorner 24.0',
    'yllcorner 38.0',
    'cellsize 0.0003',
    'NODATA_value -9999',
  ];
  return [...head, ...rows].join('\n');
}

const ROAD = JSON.stringify({
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { highway: 'primary', name: 'Invented road' },
      geometry: {
        type: 'LineString',
        coordinates: [
          [24.002, 38.002],
          [24.04, 38.04],
        ],
      },
    },
  ],
});

test('new-pack: a pack is made from files dropped on the window @journey @touch', async ({
  launch,
}) => {
  const shell = await launch();
  const { page, press, drag } = shell;
  const place = join(shell.userData, '..');
  const files = [
    ['invented_hills.asc', heights()],
    ['roads.geojson', ROAD],
    ['letter.xyz', 'no map file'],
  ].map(([name = '', text = '']) => {
    writeFileSync(join(place, name), text);
    return join(place, name);
  });
  // A text grid does not say where it lies: the file beside it does.
  writeFileSync(
    join(place, 'invented_hills.prj'),
    'GEOGCS["WGS 84",DATUM["WGS_1984",SPHEROID["WGS 84",6378137,298.257223563]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]]',
  );
  const dialog = page.getByRole('dialog', { name: 'New pack from files' });

  await test.step('the dropped files are sorted, and one that is no map is left out', async () => {
    const session = await page.context().newCDPSession(page);
    const data = { items: [], files, dragOperationsMask: 1 };
    for (const type of ['dragEnter', 'dragOver', 'drop'] as const) {
      await session.send('Input.dispatchDragEvent', { type, x: 600, y: 400, data });
    }
    await session.detach();
    await expect(dialog).toContainText('2 of 3 files will be used');
    await expect(dialog.getByRole('list', { name: 'Heights' })).toContainText('invented_hills.asc');
    await expect(dialog.getByRole('list', { name: 'Cannot be used' })).toContainText('letter.xyz');
    await expectAccessible(page);
  });

  await test.step('a corner of the area is pulled, and what the pack will be follows', async () => {
    await press(dialog.getByRole('button', { name: 'Next' }));
    await expect(dialog.getByRole('textbox', { name: 'Name' })).toHaveValue('invented hills');
    const area = dialog.locator('dd').first();
    await expect(area).toHaveText('4.2 × 5.3 km');
    await expect(dialog).toContainText('UTM 35');
    const corner = dialog.getByRole('button', { name: 'North-east corner' });
    const box = await corner.boundingBox();
    if (box === null) throw new Error('e2e: the area has no corner');
    const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await drag(at, { x: at.x - 40, y: at.y + 60 });
    await expect(area).not.toHaveText('4.2 × 5.3 km');
    await corner.focus();
    const pulled = await area.textContent();
    await page.keyboard.press('Shift+ArrowUp');
    await expect(area).not.toHaveText(pulled ?? '');
    await expectAccessible(page);
  });

  await test.step('the pack builds behind the closed dialog and opens on the map', async () => {
    await press(dialog.getByRole('button', { name: 'Build pack' }));
    await expect(dialog.getByRole('list', { name: 'Steps of the build' })).toBeVisible();
    await press(dialog.getByRole('button', { name: 'Close' }).last());
    const status = page.getByRole('region', { name: 'New pack' });
    await expect(status).toContainText('invented hills is ready', { timeout: 20_000 });
    await press(status.getByRole('button', { name: 'Show' }));
    await press(dialog.getByRole('button', { name: 'Open pack' }));
    await expect(page.getByRole('region', { name: 'Terrain pack' })).toContainText(
      'invented hills',
    );
    await drawn(() => page.getByRole('application', { name: 'Map' }).screenshot());
  });

  expect(await shell.problems()).toEqual({ violations: [], blocked: [], errors: [] });
});
