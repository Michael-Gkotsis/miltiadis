/**
 * The fixture terrain pack in a journey: opening it, its landmarks and where a place of it stands on
 * the screen (M1 plan 10.5).
 *
 * @remarks
 * Owns: the pack's folder, its landmarks, the answer to main's folder dialog, the wait until the map
 * is drawn, and a place's point of the window.
 * Does not own: what a journey expects of the pack.
 * Runs in: Node 24 (Playwright's runner).
 *
 * The folder dialog is main's, so a journey answers it in main. A canvas says nothing of what it
 * shows: the map is taken to be drawn when two pictures of it in a row are the same. A place's point
 * is asked of the running map, which answers the event that the performance scenarios send too.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Locator } from '@playwright/test';
import type { MapAdapter } from '../../src/renderer/shared/map-adapter/index.ts';
import { expect, type Shell } from './app.ts';
import type { Point } from './touch.ts';

export const PACK = fileURLToPath(new URL('./packs/fixture-tiny.tpack', import.meta.url));

export const PACK_NAME = 'Fixture tiny (fictional)';

/** A place on the ground, on WGS 84. */
export interface Place {
  readonly latDeg: number;
  readonly lonDeg: number;
}

/**
 * The landmarks of the pack, fixed by its construction (`pack synth-inputs`): bravo lies 1,000 m due
 * east of alpha, west and east of 24 degrees east, and `mgrs` is in the true zone of the place.
 */
export const LANDMARKS = readLandmarks();

type Landmark = Place & { readonly mgrs: string };

function readLandmarks(): Readonly<Record<'alpha' | 'bravo' | 'gamma', Landmark>> {
  const file = new URL('./packs/fixture-tiny.landmarks.json', import.meta.url);
  // SAFETY: a committed file of this repository, which the fixture's golden test holds.
  const { landmarks } = JSON.parse(readFileSync(file, 'utf8')) as {
    landmarks: (Landmark & { id: string })[];
  };
  const byId = (id: string): Landmark => {
    const found = landmarks.find((mark) => mark.id === id);
    if (found === undefined) throw new Error(`e2e: the pack has no landmark ${id}`);
    return found;
  };
  return { alpha: byId('alpha'), bravo: byId('bravo'), gamma: byId('gamma') };
}

/** What `picture` takes of the map, once two in a row are the same: every tile is in. */
export async function drawn(picture: () => Promise<Buffer>): Promise<Buffer> {
  let last = await picture();
  await expect
    .poll(
      async () => {
        const next = await picture();
        const isSame = next.equals(last);
        last = next;
        return isSame;
      },
      { intervals: [200] },
    )
    .toBe(true);
  return last;
}

export type PanelName = 'Drawings' | 'Layers' | 'Pack' | 'Views';

/** Opens a panel at the left of the map, unless it is open. */
export async function showPanel(
  { page, press }: Pick<Shell, 'page' | 'press'>,
  name: PanelName,
): Promise<void> {
  const lists = page.getByRole('button', { name: /^Lists/ });
  if ((await lists.getAttribute('aria-pressed')) !== 'true') await press(lists);
  const tab = page.getByRole('toolbar', { name: 'Lists' }).getByRole('button', { name });
  if ((await tab.getAttribute('aria-pressed')) !== 'true') await press(tab);
  await expect(page.getByRole('region', { name, exact: true })).toBeVisible();
}

/** Has main's next folder dialogs answer `folder`. */
export async function answerFolder(shell: Shell, folder: string): Promise<void> {
  await shell.app.evaluate(({ dialog }, chosen) => {
    dialog.showOpenDialog = () => Promise.resolve({ canceled: false, filePaths: [chosen] });
  }, folder);
}

/**
 * Opens the fixture pack, or a copy of it in `folder`, through the dialog and waits until it is drawn, with
 * the panel of the drawings open;
 * `inDialog` runs while the dialog is open.
 */
export async function openPack(
  shell: Shell,
  inDialog?: () => Promise<void>,
  folder: string = PACK,
): Promise<Locator> {
  const { page, press } = shell;
  await answerFolder(shell, folder);
  await showPanel(shell, 'Pack');
  await press(page.getByRole('button', { name: 'Open terrain pack…' }));
  await inDialog?.();
  await press(page.getByRole('button', { name: 'Open folder…' }));
  await expect(page.getByRole('region', { name: 'Terrain pack' })).toContainText(PACK_NAME);
  await showPanel(shell, 'Drawings');
  const map = page.getByRole('application', { name: 'Map' });
  // The view comes to the pack, from the empty map's zoom.
  await expect
    .poll(async () => Number(await map.getAttribute('data-zoom-milli')))
    .toBeGreaterThan(12_000);
  await drawn(() => map.screenshot());
  return map;
}

/** The point of the window where `place` is drawn now. */
export function pointOf(map: Locator, { latDeg, lonDeg }: Place): Promise<Point> {
  return map.evaluate(
    (region, [lon, lat]) => {
      let found: MapAdapter | undefined;
      const detail = (answer: MapAdapter): void => {
        found = answer;
      };
      window.dispatchEvent(new CustomEvent('miltiadis:map-request', { detail }));
      if (found === undefined) throw new Error('e2e: the application gave no map');
      const at = new Float64Array(2);
      found.camera.project(lon, lat, at);
      const box = region.getBoundingClientRect();
      return { x: box.left + (at[0] ?? 0), y: box.top + (at[1] ?? 0) };
    },
    [lonDeg, latDeg] as const,
  );
}

/** Closes the notice of a machine without graphics, which would lie over the cards of the tools. */
export async function closeGraphicsNotice({ page, press }: Shell): Promise<void> {
  const notice = page.getByRole('status').filter({ hasText: 'without graphics acceleration' });
  if ((await notice.count()) > 0) await press(notice.getByRole('button', { name: 'Dismiss' }));
}
