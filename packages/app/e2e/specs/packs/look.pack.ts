/**
 * Opens finished terrain packs one after the other in the application and takes two pictures of each,
 * for a person to look at; `packs/look.sh` runs it.
 *
 * @remarks
 * Owns: switching from pack to pack and where the pictures go (`MILTIADIS_LOOK_OUT`).
 * Does not own: whether the files of a pack are right (`pnpm tools pack verify`).
 * Runs in: Node 24 (Playwright's runner), only in the `packs` project, which exists when
 * `MILTIADIS_LOOK_PACKS` names a folder of `.tpack` folders. It is not a journey and no check runs it.
 */
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '../../fixtures/app.ts';
import { answerFolder, drawn, showPanel } from '../../fixtures/pack.ts';

const LIBRARY = process.env['MILTIADIS_LOOK_PACKS'] ?? '';
const OUT = process.env['MILTIADIS_LOOK_OUT'] ?? '';
/** Turns of the wheel from the whole map to a close view. */
const TURNS = 6;
const NOTHING = { violations: [], blocked: [], errors: [] };

test('every pack opens and is drawn @format', async ({ launch }) => {
  const packs = readdirSync(LIBRARY).filter((name) => name.endsWith('.tpack'));
  expect(packs).not.toEqual([]);
  test.setTimeout(60_000 + packs.length * 120_000);
  mkdirSync(OUT, { recursive: true });
  const shell = await launch();
  const { page } = shell;
  const map = page.getByRole('application', { name: 'Map' });
  // Without graphics acceleration a message covers the top of the map.
  const dismiss = page.getByRole('button', { name: 'Dismiss' });
  const drawnMap = () => drawn(() => map.screenshot());
  const nameOf = (pack: string): string => {
    // SAFETY: the manifest of a pack that `pack verify` passed.
    const manifest = JSON.parse(readFileSync(join(LIBRARY, pack, 'manifest.json'), 'utf8')) as {
      name: string;
    };
    return manifest.name;
  };
  // The panel shows the name of the pack before until the next one is open, so names must differ.
  expect(new Set(packs.map(nameOf)).size, 'packs of the same name').toBe(packs.length);
  await showPanel(shell, 'Pack');
  for (const pack of packs.sort()) {
    const name = nameOf(pack);
    await answerFolder(shell, join(LIBRARY, pack));
    await page
      .getByRole('button', { name: /^Open(…| terrain pack…)$/ })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open folder…' }).click();
    const open = page
      .getByRole('region', { name: 'Terrain pack' })
      .getByText(name, { exact: true });
    await expect(open).toBeVisible();
    const file = join(OUT, pack.replace(/\.tpack$/, ''));
    await drawnMap();
    if (await dismiss.isVisible()) {
      await dismiss.click();
      await drawnMap();
    }
    await page.screenshot({ path: `${file}-whole.png` });
    const box = await map.boundingBox();
    if (box === null) throw new Error('look: the map has no place in the window');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    for (let i = 0; i < TURNS; i += 1) {
      await page.mouse.wheel(0, -500);
      await drawnMap();
    }
    await page.screenshot({ path: `${file}-close.png` });
    console.log(`look: ${name}: opened`);
  }
  expect(await shell.problems()).toEqual(NOTHING);
});
