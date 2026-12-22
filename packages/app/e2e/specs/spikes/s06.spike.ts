/**
 * Spike S-06: touch injection, and the input contract of shared decisions 6.3 (M0 plan 10.4).
 *
 * @remarks
 * Criterion: touches through a DevTools protocol session pan the map by the dragged distance within
 * 2 pixels; a two-finger pinch changes the zoom; a React Aria `Button` fires `onPress` once on a tap;
 * a press of 800 ms on an element with `MenuTrigger trigger="contextMenu"` opens its menu, and
 * Chromium shows neither its own context menu nor a text selection.
 * Runs on the packaged spike build with the fuses of the end-to-end flavour (`pnpm spike S-06`): the
 * map half on the application's page, the rest on `spikes/s06.html`.
 */
import type { ElectronApplication, Page } from '@playwright/test';
import { expect, test } from '../../fixtures/app.ts';
import { recordSpike } from '../../fixtures/spike.ts';
import type { Point, Touch } from '../../fixtures/touch.ts';
import { view } from '../../fixtures/view.ts';

const DRAG = { x: 200, y: 120 };
const TOLERANCE_PX = 2;
const PRESS_MS = 800;
const PINCH = { from: 120, to: 320 };

/** The Mercator ordinate of a latitude, in degrees. */
const mercator = (latE7: number): number =>
  (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (latE7 / 1e7) * (Math.PI / 360)));

async function mapHalf(page: Page, touch: Touch) {
  const map = page.getByRole('application', { name: 'Map' });
  const box = await map.boundingBox();
  if (box === null) throw new Error('the map has no box');
  const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  // Below the centre: MapLibre 6.21 loses the movement of a touch that lies exactly on it, and the
  // warning lies over the top of the map.
  const from = { x: centre.x - DRAG.x / 2, y: centre.y + 60 };
  const before = await view(map);
  await touch.drag(from, { x: from.x + DRAG.x, y: from.y + DRAG.y });
  await expect.poll(async () => (await view(map)).lonE7).not.toBe(before.lonE7);
  const after = await view(map);
  // MapLibre's world is 512 * 2^zoom pixels wide. A drag right and down moves the centre west and north.
  const pixelsPerDegree = (512 * 2 ** (before.zoomMilli / 1000)) / 360;
  const panned = {
    x: ((before.lonE7 - after.lonE7) / 1e7) * pixelsPerDegree,
    y: (mercator(after.latE7) - mercator(before.latE7)) * pixelsPerDegree,
  };
  await touch.pinch(centre, PINCH.from, PINCH.to);
  await expect.poll(async () => (await view(map)).zoomMilli).not.toBe(after.zoomMilli);
  return { panned, zoomMilli: { before: after.zoomMilli, after: (await view(map)).zoomMilli } };
}

/** A number that the spike page keeps on its body. */
const counted = (page: Page, name: string): Promise<number> =>
  page.evaluate((key) => Number(document.body.dataset[key] ?? '0'), name);

async function middle(page: Page, name: string): Promise<Point> {
  const box = await page.getByRole('button', { name }).boundingBox();
  if (box === null) throw new Error(`no button ${name}`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** One tap on the button: the presses that `onPress` counted once its click has been seen. */
async function tapHalf(page: Page, touch: Touch): Promise<number> {
  await touch.tap(await middle(page, 'Count a press'));
  await expect.poll(() => counted(page, 'clicks')).toBe(1);
  return Number(await page.getByTestId('presses').textContent());
}

/** Holds a finger on the trigger, then on plain text; says which injection opened the menu. */
async function longPressHalf(page: Page, touch: Touch, app: ElectronApplication) {
  await app.evaluate(({ BrowserWindow }) => {
    // Emitted only for a context menu that the page did not prevent: one Chromium would show.
    const state = globalThis as { contextMenus?: number };
    state.contextMenus = 0;
    BrowserWindow.getAllWindows()[0]?.webContents.on('context-menu', () => {
      state.contextMenus = (state.contextMenus ?? 0) + 1;
    });
  });
  const menu = page.getByRole('menu');
  const trigger = await middle(page, 'Hold for the menu');
  const seen = async (): Promise<number> =>
    (await counted(page, 'clicks')) + (await counted(page, 'contextMenus'));
  const before = await seen();
  await touch.hold(trigger, PRESS_MS);
  await expect.poll(seen).toBeGreaterThan(before);
  const byTouch = (await counted(page, 'contextMenus')) > 0;
  const press = byTouch
    ? (at: Point) => touch.hold(at, PRESS_MS)
    : (at: Point) => touch.longPress(at, PRESS_MS);
  if (!byTouch) await press(trigger);
  await expect(menu).toBeVisible();
  const selections = [await page.evaluate(() => String(getSelection()))];
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);

  const paragraph = await page.getByTestId('text').boundingBox();
  if (paragraph === null) throw new Error('no text');
  const contextMenus = await counted(page, 'contextMenus');
  await press({ x: paragraph.x + 20, y: paragraph.y + paragraph.height / 2 });
  await expect.poll(() => counted(page, 'contextMenus')).toBeGreaterThan(contextMenus);
  selections.push(await page.evaluate(() => String(getSelection())));

  return {
    byTouch,
    unprevented: await counted(page, 'unpreventedContextMenus'),
    shownByChromium: await app.evaluate(
      () => (globalThis as { contextMenus?: number }).contextMenus ?? -1,
    ),
    selection: selections.join(''),
  };
}

test('S-06: touch drives the map, a button and a long-press menu @exit:M00-7', async ({
  launch,
}) => {
  const executable = process.env['MILTIADIS_SPIKE_APP'];
  if (executable === undefined)
    throw new Error('S-06 needs the spike build: run `pnpm spike S-06`');
  await recordSpike(async (seen) => {
    const shell = await launch({ executable, input: 'touch' });
    await seen(shell.app);
    const { page } = shell;
    const touch = shell.touch();
    const maxTouchPoints = await page.evaluate(() => navigator.maxTouchPoints);
    const map = await mapHalf(page, touch);
    await page.goto('app://bundle/spikes/s06.html');
    const presses = await tapHalf(page, touch);
    const longPress = await longPressHalf(page, touch, shell.app);
    const problems = await shell.problems();
    await shell.quit();

    const errorPx = {
      x: Math.abs(map.panned.x - DRAG.x),
      y: Math.abs(map.panned.y - DRAG.y),
    };
    const checks = {
      panWithinTolerance: errorPx.x <= TOLERANCE_PX && errorPx.y <= TOLERANCE_PX,
      pinchChangesZoom: map.zoomMilli.after > map.zoomMilli.before,
      onPressOnceOnTap: presses === 1,
      noChromiumContextMenu: longPress.unprevented === 0 && longPress.shownByChromium === 0,
      noTextSelection: longPress.selection === '',
      noPolicyViolation: problems.violations.length === 0,
    };
    const failed = Object.entries(checks)
      .filter(([, holds]) => !holds)
      .map(([name]) => name);
    const passed = longPress.byTouch ? 'pass' : 'fallback-taken';
    return {
      outcome: failed.length === 0 ? passed : 'fail',
      measured: {
        ...checks,
        maxTouchPoints,
        dragPx: `${String(DRAG.x)},${String(DRAG.y)}`,
        panErrorXPx: Math.round(errorPx.x * 100) / 100,
        panErrorYPx: Math.round(errorPx.y * 100) / 100,
        pinchZoomMilliBefore: map.zoomMilli.before,
        pinchZoomMilliAfter: map.zoomMilli.after,
        pressesAfterOneTap: presses,
        longPressMs: PRESS_MS,
        longPressBy: longPress.byTouch
          ? 'Input.dispatchTouchEvent'
          : 'Emulation.setEmitTouchEventsForMouse',
      },
      note:
        failed.length > 0
          ? `failed: ${failed.join(', ')}`
          : longPress.byTouch
            ? 'all by Input.dispatchTouchEvent through a DevTools protocol session'
            : "Drag, pinch and tap by Input.dispatchTouchEvent. It made no long press; that is held under Emulation.setEmitTouchEventsForMouse (mobile), Chromium's own touch emulation and gesture recogniser: a substitute for the plan's two fallbacks.",
    };
  });
});
