/**
 * The journey of a map sheet (`docs/progress/M15-reconcile.md`): a planner takes the PDF of a drawing made in
 * LibreOffice Draw, puts four of its grid crossings on the map, sees how well they fit, and finds what the
 * drawing shows on its place of the ground, flat, raised, and after the application was started again.
 *
 * @remarks
 * `fixtures/sheets/exercise-sheet.fodg` is the drawing, `.pdf` what `soffice --convert-to pdf` makes of it:
 * an invented sheet at 1:25 000 on A4 over the ground of the fixture pack.
 */
import { cpSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { geodeticFromGrid, sheetGrid, utmZone } from '@miltiadis/domain';
import type { Locator, Page } from '@playwright/test';
import { expectAccessible } from '../fixtures/accessibility.ts';
import { expect, test, type Shell } from '../fixtures/app.ts';
import {
  answerFolder,
  closeGraphicsNotice,
  drawn,
  openPack,
  PACK,
  pointOf,
  showPanel,
} from '../fixtures/pack.ts';
import type { Point } from '../fixtures/touch.ts';

const SHEET = fileURLToPath(new URL('../fixtures/sheets/exercise-sheet.pdf', import.meta.url));
/** UNITS: mm. The paper, and where the crossing of 762 and 4212 stands on it. */
const PAPER = { width: 210, height: 297, x: 45, y: 50 };
/** The part of the room that the whole sheet takes. */
const WHOLE = 0.96;
/** The middle of the red line of the drawing, in UTM zone 34. */
const ON_THE_LINE = [763_500, 4_210_400] as const;

/** Whether there is red of the drawing within 4 px of `at`. */
async function isRedAt(page: Page, at: Point): Promise<boolean> {
  const clip = { x: Math.round(at.x) - 4, y: Math.round(at.y) - 4, width: 9, height: 9 };
  const picture = await page.screenshot({ clip });
  return page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const context = new OffscreenCanvas(image.width, image.height).getContext('2d');
    if (context === null) throw new Error('no canvas');
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, image.width, image.height);
    for (let i = 0; i < data.length; i += 4) {
      const [red = 0, green = 0, blue = 0] = data.subarray(i, i + 3);
      if (red > 150 && green < 90 && blue < 100) return true;
    }
    return false;
  }, picture.toString('base64'));
}

/** Expects the line of the drawing where it belongs on the ground. */
async function expectOnItsPlace({ page }: Shell, map: Locator): Promise<void> {
  const ground = new Float64Array(2);
  geodeticFromGrid(sheetGrid('wgs84-utm', utmZone(34)), ...ON_THE_LINE, ground);
  const [latDeg = 0, lonDeg = 0] = ground;
  await drawn(() => map.screenshot());
  await expect.poll(async () => isRedAt(page, await pointOf(map, { latDeg, lonDeg }))).toBe(true);
}

test('map-sheets: a drawing saved as PDF lies on its place of the map @journey @touch', async ({
  launch,
}, info) => {
  const first = await launch();
  const { page, press, pressAt } = first;
  // Sheets are kept beside their pack, so the journey has a pack of its own.
  const own = join(first.userData, '..', 'fixture-tiny.tpack');
  cpSync(PACK, own, { recursive: true });
  const map = await openPack(first, undefined, own);
  await closeGraphicsNotice(first);
  const window = page.getByRole('dialog', { name: 'Import map sheet' });
  const paper = window.getByRole('application', { name: /^The sheet/ });

  await test.step('the page of the PDF is shown, with what is said of it', async () => {
    await showPanel(first, 'Layers');
    await press(page.getByRole('button', { name: 'Import map sheet…' }));
    await answerFolder(first, SHEET);
    await press(window.getByRole('button', { name: 'Choose a file…' }));
    await expect(window.getByRole('img', { name: 'Page 1 of the file' })).toBeVisible();
    await window.getByRole('textbox', { name: 'Marking' }).fill('EXERCISE');
    await expectAccessible(page);
    await page.screenshot({ path: info.outputPath('file.png') });
    await press(window.getByRole('button', { name: 'Next: place it' }));
    await expect(paper).toBeVisible();
  });

  await test.step('two crossings are typed and two are suggested, and they fit', async () => {
    const box = await paper.boundingBox();
    if (box === null) throw new Error('e2e: the sheet has no place');
    const scale = WHOLE * Math.min(box.width / PAPER.width, box.height / PAPER.height);
    /** Presses the crossing that lies `east` and `south` km from that of 762 and 4212. */
    const crossing = async (east: number, south: number): Promise<Locator> => {
      const x = (PAPER.x + 40 * east - PAPER.width / 2) * scale;
      const y = (PAPER.y + 40 * south - PAPER.height / 2) * scale;
      const fields = window.getByRole('textbox', { name: /^Place of point/ });
      const before = await fields.count();
      await pressAt({ x: box.x + box.width / 2 + x, y: box.y + box.height / 2 + y });
      await expect(fields).toHaveCount(before + 1);
      return fields.last();
    };
    await (await crossing(0, 0)).fill('762000 4212000');
    await (await crossing(3, 0)).fill('765000 4212000');
    await expect(window).toContainText('Placed, but not checked');
    await expect(await crossing(0, 3)).toHaveValue('762000 4209000');
    await expect(await crossing(3, 3)).toHaveValue('765000 4209000');
    await expect(window.getByRole('status')).toContainText(/Fits within [1-9] m/);
    await expectAccessible(page);
    await page.screenshot({ path: info.outputPath('placed.png') });
    await press(window.getByRole('button', { name: 'Put on the map' }));
    await expect(window).toHaveCount(0, { timeout: 30_000 });
  });

  await test.step('it lies on its place, flat and raised', async () => {
    const list = page.getByRole('list', { name: 'Map sheets' });
    await expect(list.getByRole('listitem')).toContainText('exercise-sheet');
    await expectOnItsPlace(first, map);
    await expectAccessible(page);
    await page.screenshot({ path: info.outputPath('flat.png') });
    await press(page.getByRole('button', { name: /^3D map/ }));
    await expectOnItsPlace(first, map);
    await page.screenshot({ path: info.outputPath('raised.png') });
    await press(page.getByRole('button', { name: /^3D map/ }));
    await expect(page.getByRole('region', { name: 'Project bar' })).toContainText('Saved');
  });
  expect(await first.problems()).toEqual({ violations: [], blocked: [], errors: [] });
  await first.quit();

  const second = await launch({ reopensPack: true });
  await test.step('it is there again after a new start', async () => {
    await closeGraphicsNotice(second);
    await showPanel(second, 'Layers');
    await expect(second.page.getByRole('list', { name: 'Map sheets' })).toContainText('EXERCISE');
    await expectOnItsPlace(second, second.page.getByRole('application', { name: 'Map' }));
  });
  expect(await second.problems()).toEqual({ violations: [], blocked: [], errors: [] });
  await second.quit();
});
