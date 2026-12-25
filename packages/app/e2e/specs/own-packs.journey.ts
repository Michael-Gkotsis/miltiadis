/**
 * The journey of packs that come to the planner (M2 plan 1.6): a zipped pack is chosen, another way in is
 * to drop it on the window, a file that is no pack says so, and the pack stays in the library.
 *
 * @remarks
 * Main's dialog is answered in main. A drop comes from Chromium's own input, with the path of the file, as
 * a drop from the file manager does.
 */
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { zipOf } from '../../src/main/packs/zip.testing.ts';
import { expectAccessible } from '../fixtures/accessibility.ts';
import { expect, test } from '../fixtures/app.ts';
import { answerFolder, PACK, PACK_NAME, showPanel } from '../fixtures/pack.ts';

test('own-packs: a zipped pack opens from the dialog and dropped on the window @journey @touch', async ({
  launch,
}) => {
  const shell = await launch();
  const { page, press } = shell;
  const place = join(shell.userData, '..');
  const zip = join(place, 'from-a-colleague.zip');
  const files = readdirSync(PACK, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
  zipOf(
    zip,
    files.map((file) => ({
      name: `colleague.tpack${file.slice(PACK.length).replaceAll('\\', '/')}`,
      data: readFileSync(file),
    })),
  );
  const terrain = page.getByRole('region', { name: 'Terrain pack' });
  const dialog = page.getByRole('dialog', { name: 'Open terrain pack' });

  /** Drops the file at `path` on the middle of the window. */
  const drop = async (path: string): Promise<void> => {
    const session = await page.context().newCDPSession(page);
    const data = { items: [], files: [path], dragOperationsMask: 1 };
    for (const type of ['dragEnter', 'dragOver', 'drop'] as const) {
      await session.send('Input.dispatchDragEvent', { type, x: 400, y: 300, data });
    }
    await session.detach();
  };

  await showPanel(shell, 'Pack');

  await test.step('a file that is no pack says so, and nothing is left of it', async () => {
    const letter = join(place, 'letter.zip');
    writeFileSync(letter, 'no pack');
    await drop(letter);
    await expect(page.getByRole('alert')).toContainText('The zip is damaged or incomplete.');
    await expect(dialog).toContainText('Drop a pack here, as a folder or as a zip.');
    await expectAccessible(page);
  });

  await test.step('the planner chooses the zip, and its pack is on the map', async () => {
    await answerFolder(shell, zip);
    await press(page.getByRole('button', { name: 'Open zip…' }));
    await expect(terrain).toContainText(PACK_NAME);
    await expect(dialog).toBeHidden();
    const [folder, ...others] = readdirSync(join(shell.userData, 'packs'));
    expect(others).toEqual([]);
    expect(folder).toMatch(/-[0-9a-f]{16}\.tpack$/);
  });

  await test.step('the zip may go: the pack is in the library and opens again', async () => {
    const copy = join(place, 'copy.tpack.zip');
    cpSync(zip, copy);
    rmSync(zip);
    // Dropped a second time it is the pack that is open, not a second copy. The dialog that makes packs of
    // map files gives way to a pack that is finished.
    await press(page.getByRole('button', { name: 'Open terrain pack…' }));
    await press(dialog.getByRole('button', { name: 'New pack from files…' }));
    const making = page.getByRole('dialog', { name: 'New pack from files' });
    await expect(making).toBeVisible();
    await drop(copy);
    await expect(making).toBeHidden();
    await expect(dialog).toBeHidden();
    await expect(terrain).toContainText(PACK_NAME);
    expect(readdirSync(join(shell.userData, 'packs'))).toHaveLength(1);
  });

  await test.step('the planner deletes the open pack: it leaves the map and the list, for the recycle bin', async () => {
    const bin = join(place, 'recycle-bin');
    // The recycle bin of this machine is not the test's to fill.
    await shell.app.evaluate(({ shell: system }, to) => {
      system.trashItem = async (folder) => {
        const { rename } = process.getBuiltinModule('node:fs/promises');
        await rename(folder, to);
      };
    }, bin);
    await press(page.getByRole('button', { name: 'Open terrain pack…' }));
    await press(page.getByRole('button', { name: `Delete… ${PACK_NAME}` }));
    const question = page.getByRole('dialog', { name: `Delete ${PACK_NAME}?` });
    await expect(question).toContainText('The pack is on the map. It is closed first.');
    await expectAccessible(page);
    await press(question.getByRole('button', { name: 'Keep it' }));
    await expect(question).toBeHidden();
    await expect(terrain).toContainText(PACK_NAME);

    await press(page.getByRole('button', { name: `Delete… ${PACK_NAME}` }));
    await press(question.getByRole('button', { name: 'Delete', exact: true }));
    await expect(dialog).toContainText(`${PACK_NAME} is in the recycle bin.`);
    await expect(dialog).toContainText('No terrain packs yet.');
    expect(existsSync(join(bin, 'manifest.json'))).toBe(true);
    expect(readdirSync(join(shell.userData, 'packs'))).toEqual([]);
  });

  expect(await shell.problems()).toEqual({ violations: [], blocked: [], errors: [] });
});
