/**
 * The journey of a map project (`docs/plans/map-projects.md` section 6): a planner draws, keeps a sight
 * line, takes a step back and makes it again, keeps a view, and finds all of it after the application was ended by force,
 * with what another map pack changed;
 * names a version, changes the map, goes back, saves the project to a file, and exchanges drawings with
 * another map program.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expectAccessible } from '../fixtures/accessibility.ts';
import { expect, test, type Shell } from '../fixtures/app.ts';
import {
  answerFolder,
  LANDMARKS,
  openPack,
  pointOf,
  showPanel,
  type Place,
} from '../fixtures/pack.ts';

const { alpha: from, bravo: to } = LANDMARKS;
const place = ({ lonDeg, latDeg }: Place): string => `${String(lonDeg)},${String(latDeg)}`;
const point = (name: string, at: Place): string =>
  `<Placemark><name>${name}</name><Point><coordinates>${place(at)}</coordinates></Point></Placemark>`;

/** What another map program may write: a line, a place here, one far away, and a picture on the ground. */
const WALK = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document>
<Placemark><name>Way up</name><Style><LineStyle><color>ff0000ff</color></LineStyle></Style>
<LineString><coordinates>${place(from)} ${place({ ...to, latDeg: to.latDeg - 0.004 })}</coordinates></LineString></Placemark>
${point('Spring', to)}${point('Hut', { lonDeg: 10, latDeg: 50 })}
<GroundOverlay><name>Aerial photo</name><Icon><href>photo.png</href></Icon></GroundOverlay>
</Document></kml>`;

/**
 * Makes the saved project one that was made with another map pack, on which the sight line was clear: its
 * objects are named by their digests, so each that changes is written anew.
 */
function madeElsewhere(userData: string): void {
  const [uid = ''] = readdirSync(join(userData, 'projects'));
  const at = (...path: string[]): string => join(userData, 'projects', uid, ...path);
  const read = (digest: string): string => readFileSync(at('objects', digest), 'utf8');
  const write = (text: string): string => {
    const digest = createHash('sha256').update(text).digest('hex');
    writeFileSync(at('objects', digest), text);
    return digest;
  };
  const head = JSON.parse(readFileSync(at('head.json'), 'utf8')) as { manifest: string };
  const manifest = JSON.parse(read(head.manifest)) as {
    pack: { name: string; contentHash: string };
    entries: { path: string; sha256: string; bytes: number }[];
  };
  const { contentHash } = manifest.pack;
  manifest.pack = { ...manifest.pack, name: 'Older survey', contentHash: 'c'.repeat(64) };
  const terrain = manifest.entries.find(({ path }) => path === 'terrain.json');
  if (terrain === undefined) throw new Error('nothing was kept');
  const kept = read(terrain.sha256)
    .replace(contentHash, manifest.pack.contentHash)
    .replace('"sees":"hidden"', '"sees":"visible"');
  Object.assign(terrain, { sha256: write(kept), bytes: Buffer.byteLength(kept) });
  head.manifest = write(JSON.stringify(manifest));
  writeFileSync(at('head.json'), JSON.stringify(head));
}

/** The parts of the window that this journey looks at. */
function partsOf({ page, press }: Shell) {
  const bar = page.getByRole('region', { name: 'Project bar' });
  const fromMenu = async (item: string | RegExp): Promise<void> => {
    await press(bar.getByRole('button', { name: /^Project: / }));
    await press(page.getByRole('menuitem', { name: item }));
  };
  const rows = page
    .getByRole('group', { name: 'Everything drawn and kept on the map' })
    .getByRole('listitem');
  return {
    bar,
    fromMenu,
    lines: rows.filter({ hasNotText: 'Line of sight' }),
    kept: rows.filter({ hasText: 'Line of sight' }),
    versions: page.getByRole('region', { name: 'Versions' }),
    scale: page.getByText(/^Scale 1:/),
    views: page.getByRole('region', { name: 'Views', exact: true }),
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

  let near = '';
  await test.step('a view is kept under a name', async () => {
    const { page, press } = first;
    const { scale, views, bar } = partsOf(first);
    const whole = await scale.textContent();
    await press(page.getByRole('button', { name: 'Zoom in' }));
    await expect(scale).not.toHaveText(whole ?? '');
    const relief = page.getByRole('button', { name: /^3D map/ });
    await press(relief);
    await expect(relief).toHaveAttribute('aria-pressed', 'true');
    near = (await scale.textContent()) ?? '';
    await showPanel(first, 'Views');
    await press(views.getByRole('button', { name: 'Keep this view…' }));
    const naming = page.getByRole('dialog', { name: 'Keep this view' });
    await naming.getByRole('textbox', { name: 'Name' }).fill('Crossing');
    await press(naming.getByRole('button', { name: 'Keep' }));
    await expect(views.getByRole('listitem')).toContainText(`Crossing3D, ${near.slice(6)}`);
    await expectAccessible(page);
    await page.screenshot({ path: info.outputPath('views.png') });
    await expect(bar).toContainText('Saved');
  });

  await test.step('the application ends without a word', async () => {
    await first.crash();
    madeElsewhere(first.userData);
  });

  const shell = await launch({ reopensPack: true });
  const { page, press } = shell;
  const { bar, fromMenu, lines, kept, versions, undo, redo, scale, views } = partsOf(shell);

  await test.step('everything is there again, and the panel that was open', async () => {
    await expect(views).toBeVisible();
    await showPanel(shell, 'Drawings');
    await expect(lines).toHaveCount(1);
    await expect(lines).toContainText('1000 m');
    await expect(kept).toContainText('hidden');
    const other = page.getByRole('status').filter({ hasText: 'Made with “Older survey”' });
    await expect(other).toContainText(
      '1 kept line or view was worked out again; 1 has a different answer.',
    );
    await page.screenshot({ path: info.outputPath('other-pack.png') });
    await press(other.getByRole('button', { name: 'Show what changed' }));
    const changed = page.getByRole('dialog', { name: 'What changed' });
    await expect(changed.getByRole('listitem')).toContainText('Was: seen. Now: hidden.');
    await expectAccessible(page);
    await page.keyboard.press('Escape');
    await press(other.getByRole('button', { name: 'Dismiss' }));
    await expect(scale).toHaveText(near);
    const relief = page.getByRole('button', { name: /^3D map/ });
    await expect(relief).toHaveAttribute('aria-pressed', 'true');
    await page.screenshot({ path: info.outputPath('reopened.png') });
    await press(relief);
    await expect(relief).toHaveAttribute('aria-pressed', 'false');
    await press(page.getByRole('button', { name: /^Whole map/ }));
    await expect(scale).not.toHaveText(near);
    await showPanel(shell, 'Views');
    await press(views.getByRole('button', { name: /^Crossing/ }));
    await expect(scale).toHaveText(near);
    await expect(relief).toHaveAttribute('aria-pressed', 'true');
    await press(relief);
    await showPanel(shell, 'Drawings');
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

  await test.step('drawings of another program are looked at, brought in as one step and sent out', async () => {
    const walk = join(shell.userData, '..', 'walk.kml');
    writeFileSync(walk, WALK);
    await answerFolder(shell, walk);
    await fromMenu('Bring in drawings…');
    const window = page.getByRole('dialog', { name: 'Bring in drawings' });
    await expect(window).toContainText('walk.kml · 3 of 4 things can be drawn');
    await expect(window.getByRole('listitem').filter({ hasText: 'Hut' })).toContainText(
      'outside this map',
    );
    await expectAccessible(page);
    await page.screenshot({ path: info.outputPath('bring-in.png') });
    await press(window.getByText('Hut'));
    await press(window.getByRole('button', { name: 'Bring in 2 drawings' }));
    await expect(lines).toHaveCount(3);
    await press(undo);
    await expect(lines).toHaveCount(1);
    await press(redo);
    await expect(lines).toHaveCount(3);

    const target = join(shell.userData, '..', 'crossing.geojson');
    await shell.app.evaluate(({ dialog: system }, filePath) => {
      system.showSaveDialog = () => Promise.resolve({ canceled: false, filePath });
    }, target);
    await press(bar.getByRole('button', { name: 'Export' }));
    await page.screenshot({ path: info.outputPath('export.png') });
    await press(page.getByRole('menuitem', { name: /GeoJSON/ }));
    const written = (): string => (existsSync(target) ? readFileSync(target, 'utf8') : '');
    await expect.poll(written).toContain('"Way up"');
  });

  expect(await shell.problems()).toEqual({ violations: [], blocked: [], errors: [] });
  await shell.quit();
});
