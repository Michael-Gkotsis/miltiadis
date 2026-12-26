/**
 * The journey of the studio (M2 plan 1.11): a planner draws a line, makes a video of it, sees it fill half its
 * way in a picture of that moment and the whole way at the end, makes the video shorter, takes a step back,
 * saves it as a file, and goes back to the map, which is as it was.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { expectAccessible } from '../fixtures/accessibility.ts';
import { expect, test } from '../fixtures/app.ts';
import { closeGraphicsNotice, LANDMARKS, openPack, pointOf, showPanel } from '../fixtures/pack.ts';
import { view } from '../fixtures/view.ts';

/** How a Matroska file, and so a WebM file, begins. */
const EBML = Buffer.from([0x1a, 0x45, 0xdf, 0xa3]);

/** How many dots of the PNG file `path` have the colour of a new line, of its width and height too. */
function lineDots(page: Page, path: string): Promise<{ dots: number; size: string }> {
  return page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));
    const picture = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const { width, height } = picture;
    const context = new OffscreenCanvas(width, height).getContext('2d');
    if (context === null) throw new Error('no canvas');
    context.drawImage(picture, 0, 0);
    const { data } = context.getImageData(0, 0, width, height);
    let dots = 0;
    for (let i = 0; i < data.length; i += 4) {
      const [red = 0, green = 0, blue = 0] = data.subarray(i, i + 3);
      if (red > 215 && green > 140 && green < 200 && blue < 100) dots += 1;
    }
    return { dots, size: `${String(width)} x ${String(height)}` };
  }, readFileSync(path).toString('base64'));
}

test('studio: a line fills up in a video that is saved as a file @journey @touch', async ({
  launch,
}, info) => {
  const shell = await launch();
  const { page, press, pressAt } = shell;
  const map = await openPack(shell);
  await closeGraphicsNotice(shell);
  const window = page.getByRole('dialog', { name: 'Save the video' });
  /** Saves what the open window has chosen, under `name`. */
  const saveAs = async (name: string): Promise<string> => {
    const target = join(shell.userData, '..', name);
    await shell.app.evaluate(({ dialog: system }, filePath) => {
      system.showSaveDialog = () => Promise.resolve({ canceled: false, filePath });
    }, target);
    await press(window.getByText('1280 × 720'));
    await press(window.getByRole('button', { name: 'Save', exact: true }));
    await expect(window).toContainText('Saved.', { timeout: 20_000 });
    await page.keyboard.press('Escape');
    expect(existsSync(target)).toBe(true);
    return target;
  };

  await test.step('a drawn line becomes a video', async () => {
    // Beside the names of the landmarks, which lie over a line and would hide some of its dots.
    const beside = ({ x, y }: { x: number; y: number }) => ({ x, y: y - 40 });
    const [alpha, bravo] = [
      beside(await pointOf(map, LANDMARKS.alpha)),
      beside(await pointOf(map, LANDMARKS.bravo)),
    ];
    await page.keyboard.press('d');
    await pressAt(alpha);
    await pressAt(bravo);
    await page.keyboard.press('Enter');
    // There and back: the panel is where it was, and the ground did not move aside for it.
    await showPanel(shell, 'Drawings');
    const before = await view(map);
    const make = page.getByRole('button', { name: 'Make from all drawings' });
    await page.keyboard.press('F5');
    await expect(make).toBeVisible();
    await page.keyboard.press('F5');
    await showPanel(shell, 'Drawings');
    expect(await view(map)).toEqual(before);
    await page.keyboard.press('F5');
    await press(make);
    await expect(
      page.getByRole('button', { name: /^Distance 1, Line: Fills along it/ }),
    ).toBeVisible();
    await expectAccessible(page);
  });

  await test.step('the guide is read beside the studio, and Esc in it closes only the guide', async () => {
    await press(
      page
        .getByRole('region', { name: 'Studio' })
        .getByRole('button', { name: 'Guide', exact: true }),
    );
    const guide = page.getByRole('complementary', { name: 'Guide' });
    await press(guide.getByRole('button', { name: 'Choose when something happens' }));
    await page.keyboard.press('Escape');
    await expect(guide).toBeHidden();
    await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible();
  });

  await test.step('half way through its step half of the line is there', async () => {
    // The line takes from 0.5 s to 3.5 s.
    await page.keyboard.press('Home');
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Shift+ArrowRight');
    await page.screenshot({ path: info.outputPath('studio.png') });
    await page.keyboard.press('Control+Shift+e');
    const half = await lineDots(page, await saveAs('half.png'));
    await page.keyboard.press('End');
    await page.keyboard.press('Control+Shift+e');
    const whole = await lineDots(page, await saveAs('whole.png'));
    expect(whole.size).toBe('1280 x 720');
    expect(half.dots / whole.dots).toBeGreaterThan(0.4);
    expect(half.dots / whole.dots).toBeLessThan(0.6);
  });

  await test.step('it is made shorter, step by step, and one step is taken back', async () => {
    const card = page.getByRole('region', { name: 'The chosen step' });
    const label = page.getByRole('button', { name: /^Distance 1, Label/ });
    await press(label);
    await page.keyboard.press('Delete');
    await expect(label).toHaveCount(0);
    await page.keyboard.press('Control+z');
    await expect(label).toHaveCount(1);
    await page.keyboard.press('Control+y');
    await expect(label).toHaveCount(0);
    await press(page.getByRole('button', { name: /^Distance 1, Line/ }));
    await card.getByLabel('Begins at (s)').fill('0');
    await card.getByLabel('Takes (s)').fill('0.1');
    await page.keyboard.press('Tab');
    // The arrows are the video's own keys, but not while a choice has the focus.
    await card.getByRole('radio', { name: 'Appears' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(card.getByRole('radio', { name: 'Changes' })).toBeChecked();
    // Or the next arrow would move the video.
    await expect(card.getByRole('radio', { name: 'Changes' })).toBeFocused();
    await page.keyboard.press('Control+z');
    await press(page.getByRole('button', { name: 'Video…', exact: true }));
    await page.getByLabel('Length in seconds').fill('0.1');
    await page.keyboard.press('Escape');
    await expect(page.getByText(/ of 0:00\.1$/)).toBeVisible();
  });

  await test.step('it is saved as a video', async () => {
    await page.keyboard.press('Control+e');
    // It opens the studio, and never loads the page again as in a browser, also while a window is open.
    await page.keyboard.press('F5');
    await press(window.getByText('WebM', { exact: true }));
    await expectAccessible(page);
    await page.screenshot({ path: info.outputPath('save.png') });
    const film = readFileSync(await saveAs('line.webm'));
    expect(film.subarray(0, EBML.length)).toEqual(EBML);
    expect(film.includes('V_VP9')).toBe(true);
  });

  await test.step('the map is as it was', async () => {
    await page.keyboard.press('F5');
    await expect(page.getByRole('region', { name: 'Drawings', exact: true })).toContainText(
      '1000 m',
    );
    await expect(page.getByRole('region', { name: 'Bar at the top' })).toContainText('Saved');
    await page.screenshot({ path: info.outputPath('map.png') });
  });

  expect(await shell.problems()).toEqual({ violations: [], blocked: [], errors: [] });
  await shell.quit();
});
