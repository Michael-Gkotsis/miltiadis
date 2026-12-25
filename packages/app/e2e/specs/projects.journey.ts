/**
 * The journey of a map project (`docs/plans/map-projects.md` section 6): a planner draws, keeps a sight
 * line, takes a step back and makes it again, and finds all of it after the application was ended by force;
 * names a version, changes the map, goes back, and saves the project to a file.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { expectAccessible } from '../fixtures/accessibility.ts';
import { expect, test, type Shell } from '../fixtures/app.ts';
import { LANDMARKS, openPack, pointOf } from '../fixtures/pack.ts';

/** The parts of the window that this journey looks at. */
function partsOf({ page, press }: Shell) {
  const bar = page.getByRole('region', { name: 'Project bar' });
  const fromMenu = async (item: string | RegExp): Promise<void> => {
    await press(bar.getByRole('button', { name: /^Project: / }));
    await press(page.getByRole('menuitem', { name: item }));
  };
  return {
    bar,
    fromMenu,
    lines: page.getByRole('list', { name: 'Measurements' }).getByRole('listitem'),
    kept: page.getByRole('list', { name: 'Kept lines and views' }),
    versions: page.getByRole('region', { name: 'Versions' }),
    undo: bar.getByRole('button', { name: /^Undo/ }),
    redo: bar.getByRole('button', { name: /^Redo/ }),
  };
}

test('projects: work is there after a crash, and a version brings back what was @journey @touch', async ({
  launch,
}, info) => {
  const first = await launch();
  const map = await openPack(first);
  const [alpha, bravo, gamma] = await Promise.all([
    pointOf(map, LANDMARKS.alpha),
    pointOf(map, LANDMARKS.bravo),
    pointOf(map, LANDMARKS.gamma),
  ]);

  await test.step('one undo goes back through drawings and kept lines alike', async () => {
    const { page, press, pressAt } = first;
    const { lines, kept, undo, redo, bar } = partsOf(first);
    // On a machine without graphics the notice of it would lie over the cards.
    const notice = page.getByRole('button', { name: 'Dismiss' });
    if ((await notice.count()) > 0) await press(notice);
    await expect(undo).toBeDisabled();
    await page.keyboard.press('d');
    await pressAt(alpha);
    await pressAt(bravo);
    await page.keyboard.press('Enter');
    await expect(lines).toHaveCount(1);
    await page.keyboard.press('l');
    await pressAt(gamma);
    await pressAt(alpha);
    const sight = page.getByRole('region', { name: 'Line of sight', exact: true });
    await press(sight.getByRole('button', { name: 'Keep on map' }));
    await expect(kept).toBeVisible();
    await press(undo);
    await expect(kept).toHaveCount(0);
    await press(undo);
    await expect(lines).toHaveCount(0);
    await press(redo);
    await press(redo);
    await expect(lines).toHaveCount(1);
    await expect(kept).toBeVisible();
    await expect(bar).toContainText('Saved');
    await page.screenshot({ path: info.outputPath('drawn.png') });
  });

  await test.step('the process is ended without a word', async () => {
    await first.crash();
  });

  const shell = await launch({ reopensPack: true });
  const { page, press } = shell;
  const { bar, fromMenu, lines, kept, versions } = partsOf(shell);

  await test.step('everything is there again', async () => {
    await expect(lines).toHaveCount(1);
    await expect(lines).toContainText('1000 m');
    await expect(kept).toContainText('hidden');
    await page.screenshot({ path: info.outputPath('reopened.png') });
  });

  await test.step('a version is named, and going back to it brings back the map as it was', async () => {
    await fromMenu('Versions');
    await press(versions.getByRole('button', { name: 'Name a version now…' }));
    const naming = page.getByRole('dialog', { name: 'Name a version' });
    await naming.getByRole('textbox', { name: 'Name' }).fill('Before the change');
    await press(naming.getByRole('button', { name: 'Keep' }));
    await expect(versions).toContainText('Before the change');
    await expectAccessible(page);
    await press(lines.getByRole('button').first());
    await page.keyboard.press('Delete');
    await expect(lines).toHaveCount(0);
    await press(versions.getByRole('button', { name: /^Before the change/ }));
    await press(versions.getByRole('button', { name: 'Go back to “Before the change”' }));
    await expect(lines).toHaveCount(1);
    await page.screenshot({ path: info.outputPath('versions.png') });
  });

  await test.step('it is saved to a file, and listed under its map pack', async () => {
    const target = join(shell.userData, '..', 'crossing.miltiadis');
    await shell.app.evaluate(({ dialog: system }, filePath) => {
      system.showSaveDialog = () => Promise.resolve({ canceled: false, filePath });
    }, target);
    await page.keyboard.press('Control+s');
    await expect.poll(() => existsSync(target)).toBe(true);
    await expect(bar).toContainText('Saved');
    await page.keyboard.press('Control+o');
    const projects = page.getByRole('dialog', { name: 'Projects' });
    await expect(projects).toContainText('1 project on this map pack');
    await expect(projects).toContainText('1 drawing');
    await page.screenshot({ path: info.outputPath('projects.png') });
    await page.keyboard.press('Escape');
  });

  expect(await shell.problems()).toEqual({ violations: [], blocked: [], errors: [] });
  await shell.quit();
});
