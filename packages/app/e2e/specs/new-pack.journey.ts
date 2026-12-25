/**
 * The journey of a planner who makes a pack from their own files (M2 plan 1.6, T26): files are dropped on
 * the window, the area is pulled, the pack builds behind the closed dialog and opens on the map. Then finer
 * heights are added to a part of it (4.16, T22) and taken away.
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

/** Cells of each grid along each side: at 0.0003 degrees each, about 4 km by 5 km in all. */
const SIDE = 160;

/** Hills of up to 300 m as an ESRI text grid in WGS 84 degrees, with its south-west corner at `corner`. */
function heights(corner: readonly [number, number], cellDeg: number): string {
  const rows = Array.from({ length: SIDE }, (_, y) =>
    Array.from({ length: SIDE }, (_, x) =>
      (150 + 100 * Math.sin(x / 12) + 50 * Math.cos(y / 9)).toFixed(1),
    ).join(' '),
  );
  const head = [
    `ncols ${String(SIDE)}`,
    `nrows ${String(SIDE)}`,
    `xllcorner ${String(corner[0])}`,
    `yllcorner ${String(corner[1])}`,
    `cellsize ${String(cellDeg)}`,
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

/** A house of some 100 m, of which nobody says how high it is. */
const HOUSE = JSON.stringify({
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { building: 'yes' },
      geometry: {
        type: 'Polygon',
        coordinates: [
          [
            [24.02, 38.02],
            [24.021, 38.02],
            [24.021, 38.021],
            [24.02, 38.021],
            [24.02, 38.02],
          ],
        ],
      },
    },
  ],
});

const WGS_84 =
  'GEOGCS["WGS 84",DATUM["WGS_1984",SPHEROID["WGS 84",6378137,298.257223563]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]]';

test('new-pack: a pack is made from files dropped on the window @journey @touch', async ({
  launch,
}) => {
  const shell = await launch();
  const { page, press, drag } = shell;
  const place = join(shell.userData, '..');
  const files = [
    ['invented_hills.asc', heights([24, 38], 0.0003)],
    ['roads.geojson', ROAD],
    ['houses.geojson', HOUSE],
    ['letter.xyz', 'no map file'],
    ['mound_survey.asc', heights([24.01, 38.01], 0.00005)],
  ].map(([name = '', text = '']) => {
    writeFileSync(join(place, name), text);
    return join(place, name);
  });
  const [survey = ''] = files.splice(4);
  // A text grid does not say where it lies: the file beside it does.
  for (const name of ['invented_hills.prj', 'mound_survey.prj']) {
    writeFileSync(join(place, name), WGS_84);
  }
  const drop = async (paths: readonly string[]): Promise<void> => {
    const session = await page.context().newCDPSession(page);
    const data = { items: [], files: [...paths], dragOperationsMask: 1 };
    for (const type of ['dragEnter', 'dragOver', 'drop'] as const) {
      await session.send('Input.dispatchDragEvent', { type, x: 600, y: 400, data });
    }
    await session.detach();
  };
  const dialog = page.getByRole('dialog', { name: 'New pack from files' });

  await test.step('the dropped files are sorted, and one that is no map is left out', async () => {
    await drop(files);
    await expect(dialog).toContainText('3 of 4 files will be used');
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

  await test.step('the house stands up in 3D, and the map says that its height is an estimate', async () => {
    const note = page.getByText('Buildings and trees: estimated heights');
    await expect(note).toHaveCount(0);
    const relief = page.getByRole('button', { name: /^3D map/ });
    await press(relief);
    await expect(note).toBeVisible();
    const layers = page.getByRole('button', { name: 'Layers', exact: true });
    await press(layers);
    await expect(page.getByRole('switch', { name: 'Buildings and trees in 3D' })).toBeChecked();
    await expectAccessible(page);
    await press(page.getByRole('button', { name: 'Pack', exact: true }));
    await press(relief);
    await expect(note).toHaveCount(0);
  });

  await test.step('better heights are added to the open pack and taken away again', async () => {
    const added = page.getByRole('region', { name: 'Better heights' });
    const heightsDialog = page.getByRole('dialog', { name: 'Add better heights' });
    await press(
      page
        .getByRole('region', { name: 'Terrain pack' })
        .getByRole('button', { name: 'Add better heights…' }),
    );
    await drop([survey]);
    await expect(heightsDialog.getByRole('list', { name: 'Heights' })).toContainText(
      'mound_survey.asc',
    );
    await press(heightsDialog.getByRole('button', { name: 'Next' }));
    await expect(heightsDialog.getByRole('textbox', { name: 'Name' })).toHaveValue('mound survey');
    await expectAccessible(page);
    await press(heightsDialog.getByRole('button', { name: 'Add heights' }));
    await expect(heightsDialog).toContainText('mound survey was added', { timeout: 20_000 });
    await expect(heightsDialog).toContainText('Difference from the pack along the edge');
    await expectAccessible(page);
    await press(heightsDialog.getByRole('button', { name: 'Done' }));
    await press(added.getByRole('button', { name: 'mound survey: show on the map' }));
    await drawn(() => page.getByRole('application', { name: 'Map' }).screenshot());
    await press(added.getByRole('button', { name: 'Remove mound survey' }));
    await expect(added).toHaveCount(0);
  });

  expect(await shell.problems()).toEqual({ violations: [], blocked: [], errors: [] });
});
