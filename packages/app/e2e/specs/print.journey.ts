/**
 * The journey of the printed map (`docs/plans/map-print.md` section 6): a planner draws a line of a known
 * length, looks at the sheet, divides the ground into two sheets, and saves a PDF, in which the paper, the
 * grid and the line have the size that the scale states.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expectAccessible } from '../fixtures/accessibility.ts';
import { expect, test } from '../fixtures/app.ts';
import { LANDMARKS, openPack, pointOf } from '../fixtures/pack.ts';
import { pagesOf, type PaperLine } from '../fixtures/pdf.ts';

/** UNITS: mm. A kilometre at 1:25 000. */
const KILOMETRE = 40;

const lengthOf = (line: PaperLine): number =>
  line.slice(1).reduce((sum, [x, y], i) => {
    const [fromX = x, fromY = y] = line[i] ?? [];
    return sum + Math.hypot(x - fromX, y - fromY);
  }, 0);

test('print: two sheets to join are saved as a PDF that is true to scale @journey @touch', async ({
  launch,
}, info) => {
  const shell = await launch();
  const { page, press, pressAt } = shell;
  const map = await openPack(shell);
  const bar = page.getByRole('region', { name: 'Project bar' });
  const window = page.getByRole('dialog', { name: 'Print' });
  const target = join(shell.userData, '..', 'printed.pdf');

  await test.step('the sheet shows what will be printed', async () => {
    const notice = page.getByRole('button', { name: 'Dismiss' });
    if ((await notice.count()) > 0) await press(notice);
    const [from, to] = [await pointOf(map, LANDMARKS.alpha), await pointOf(map, LANDMARKS.bravo)];
    await page.keyboard.press('d');
    await pressAt(from);
    await pressAt(to);
    await page.keyboard.press('Enter');
    await press(bar.getByRole('button', { name: 'Export' }));
    await press(page.getByRole('menuitem', { name: /^Print or PDF/ }));
    await expect(window).toContainText('1 cm is 250 m');
    await expect(window.locator('[data-ready="true"]')).toBeVisible();
    await expectAccessible(page);
    await page.screenshot({ path: info.outputPath('sheet.png') });
  });

  await test.step('the ground is divided and saved', async () => {
    await press(window.getByText('Several, to join'));
    await press(window.getByRole('button', { name: /Down/ }));
    await press(page.getByRole('option', { name: '1 down' }));
    await expect(window).toContainText('3 pages: an overview and 2 sheets, A4');
    await page.screenshot({ path: info.outputPath('sheets.png') });
    await shell.app.evaluate(({ dialog }, filePath) => {
      dialog.showSaveDialog = () => Promise.resolve({ canceled: false, filePath });
    }, target);
    await press(window.getByRole('button', { name: 'Save PDF…' }));
    await expect.poll(() => existsSync(target), { timeout: 20_000 }).toBe(true);
    await expect(window.getByRole('progressbar')).toHaveCount(0);
  });

  await test.step('the pages measure what the scale says', () => {
    const pages = pagesOf(readFileSync(target));
    expect(pages).toHaveLength(3);
    for (const { width, height } of pages) {
      expect(width).toBeCloseTo(297, 0);
      expect(height).toBeCloseTo(210, 0);
    }
    const drawn: number[] = [];
    for (const { lines } of pages.slice(1)) {
      const upright = lines.filter(
        ([a, b, more]) =>
          a !== undefined &&
          b !== undefined &&
          more === undefined &&
          a[0] === b[0] &&
          Math.abs(a[1] - b[1]) > 100,
      );
      const places = upright.map(([a]) => a?.[0] ?? 0).sort((a, b) => a - b);
      expect(places.length).toBeGreaterThan(4);
      for (const [i, place] of places.slice(1).entries()) {
        expect(Math.abs(place - (places[i] ?? 0) - KILOMETRE)).toBeLessThan(0.05);
      }
      drawn.push(...lines.map(lengthOf).filter((length) => Math.abs(length - KILOMETRE) < 0.2));
    }
    // The line of 1000 m that was drawn between the landmarks.
    expect(drawn.length).toBeGreaterThan(0);
  });

  await test.step('the map comes back with its keys', async () => {
    await page.keyboard.press('Escape');
    await expect(window).toHaveCount(0);
    await expect(map).toBeVisible();
    await page.keyboard.press('Control+p');
    await expect(window).toContainText('3 pages');
    await page.keyboard.press('Escape');
  });

  expect(await shell.problems()).toEqual({ violations: [], blocked: [], errors: [] });
  await shell.quit();
});
