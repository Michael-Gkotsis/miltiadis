/**
 * The journey of a planner who has only a CAD drawing (M18 plan, T07, T08): it asks once in which system it
 * was drawn, its layers are what their names say, one is said otherwise, and the pack opens on the map.
 *
 * @remarks
 * The drawing is written here: invented contour lines, roads and houses.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expectAccessible } from '../fixtures/accessibility.ts';
import { expect, test } from '../fixtures/app.ts';
import { drawn } from '../fixtures/pack.ts';

/** The south-west corner of the drawing, in metres of UTM 34N. */
const CORNER = [430_000, 4_440_000] as const;

/** Lines through `places`, in metres from the corner, as the format has them: a code and a value in turn. */
function line(
  layer: string,
  places: readonly (readonly [number, number])[],
  { height = 0, isClosed = false } = {},
): string {
  const head = ['0', 'LWPOLYLINE', '8', layer, '90', places.length, '70', isClosed ? 1 : 0];
  const points = places.flatMap(([x, y]) => ['10', CORNER[0] + x, '20', CORNER[1] + y]);
  return [...head, '38', height, ...points].join('\n');
}

const along = Array.from({ length: 41 }, (_, i) => i * 50);
/** A slope with waves that rises 10 m every 100 m to the north. */
const contours = Array.from({ length: 20 }, (_, i) =>
  line(
    'CONTOUR_10M',
    along.map((x) => [x, 40 + i * 100 + 30 * Math.sin(x / 200)]),
    { height: 200 + i * 10 },
  ),
);
const house = (x: number, y: number): string =>
  line(
    'BUILDING_OUTLINE',
    [
      [x, y],
      [x + 15, y],
      [x + 15, y + 10],
      [x, y + 10],
    ],
    { isClosed: true },
  );
const DRAWING = [
  ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1027', '0', 'ENDSEC'].join('\n'),
  ['0', 'SECTION', '2', 'ENTITIES'].join('\n'),
  ...contours,
  line('ΔΡΟΜΟΙ', [
    [100, 100],
    [1900, 1800],
  ]),
  ...[0, 1, 2, 3].map((i) => house(900 + i * 30, 1000)),
  line('AXIS_7', [
    [100, 1500],
    [1900, 1400],
  ]),
  ['0', 'ENDSEC', '0', 'EOF', ''].join('\n'),
].join('\n');

test('drawing-pack: a pack is made of the layers of a drawing @journey @touch', async ({
  launch,
}) => {
  const shell = await launch();
  const { page, press } = shell;
  const path = join(shell.userData, '..', 'village_plan.dxf');
  writeFileSync(path, DRAWING);
  const dialog = page.getByRole('dialog', { name: 'New pack from files' });
  const choose = async (label: string, option: string): Promise<void> => {
    await press(dialog.getByRole('button', { name: label }));
    await press(page.getByRole('option', { name: option, exact: true }));
  };

  await test.step('the drawing asks for its system, and its layers say what they show', async () => {
    const session = await page.context().newCDPSession(page);
    const data = { items: [], files: [path], dragOperationsMask: 1 };
    for (const type of ['dragEnter', 'dragOver', 'drop'] as const) {
      await session.send('Input.dispatchDragEvent', { type, x: 600, y: 400, data });
    }
    await session.detach();
    await expect(dialog).toContainText('1 of 1 file needs an answer');
    await choose('Coordinate system of village_plan.dxf', 'UTM 34N, WGS 84');
    await expect(dialog).toContainText('3 of 4 layers will be used');
    const layers = dialog.getByRole('list', { name: 'Layers of village_plan.dxf' });
    await expect(layers.getByRole('listitem')).toContainText([
      /CONTOUR_10M20 lines, with heights.*Heights/,
      /ΔΡΟΜΟΙ1 line.*Roads/,
      /BUILDING_OUTLINE4 areas.*Buildings/,
      /AXIS_71 line.*Not used/,
    ]);
    await choose('What layer AXIS_7 shows', 'Rivers and streams');
    await expect(dialog).toContainText('4 of 4 layers will be used');
    await expectAccessible(page);
  });

  await test.step('the heights between the lines are said to be found, and the pack opens', async () => {
    await press(dialog.getByRole('button', { name: 'Next' }));
    await expect(dialog.getByRole('textbox', { name: 'Name' })).toHaveValue('village plan');
    await expect(dialog).toContainText('Found by comparing heights inside village_plan.dxf');
    await press(dialog.getByRole('button', { name: 'Build pack' }));
    await expect(dialog).toContainText('village plan is ready', { timeout: 20_000 });
    await press(dialog.getByRole('button', { name: 'Open pack' }));
    await press(page.getByRole('button', { name: 'Pack', exact: true }));
    await expect(page.getByRole('region', { name: 'Terrain pack' })).toContainText('village plan');
    await drawn(() => page.getByRole('application', { name: 'Map' }).screenshot());
  });

  expect(await shell.problems()).toEqual({ violations: [], blocked: [], errors: [] });
});
