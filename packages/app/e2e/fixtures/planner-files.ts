/**
 * Files as a planner has them, with invented ground: heights as text grids, and dropping files on the window.
 *
 * @remarks
 * Owns: writing a grid with the file that says where it lies, the drop, and a new pack made from one grid.
 * Does not own: what a journey expects of the packs.
 * Runs in: Node 24 (Playwright's runner).
 *
 * A drop comes from Chromium's own input, with the paths of the files, as a drop from the file manager does.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, type Shell } from './app.ts';

/** A grid of heights. */
export interface HeightGrid {
  /** Its south-west corner, in degrees. */
  readonly corner: readonly [lonDeg: number, latDeg: number];
  readonly cellDeg: number;
  readonly cols: number;
  readonly rows: number;
}

const WGS_84 =
  'GEOGCS["WGS 84",DATUM["WGS_1984",SPHEROID["WGS 84",6378137,298.257223563]],PRIMEM["Greenwich",0],UNIT["degree",0.0174532925199433]]';

/** Writes hills of up to 300 m as the ESRI text grid `name`.asc in `folder`; gives its path. */
export function writeHeights(folder: string, name: string, grid: HeightGrid): string {
  const { corner, cellDeg, cols, rows } = grid;
  const lines = Array.from({ length: rows }, (_, y) =>
    Array.from({ length: cols }, (_, x) =>
      (150 + 100 * Math.sin(x / 12) + 50 * Math.cos(y / 9)).toFixed(1),
    ).join(' '),
  );
  const head = [
    `ncols ${String(cols)}`,
    `nrows ${String(rows)}`,
    `xllcorner ${String(corner[0])}`,
    `yllcorner ${String(corner[1])}`,
    `cellsize ${String(cellDeg)}`,
    'NODATA_value -9999',
  ];
  const path = join(folder, `${name}.asc`);
  writeFileSync(path, [...head, ...lines].join('\n'));
  // A text grid does not say where it lies: the file beside it does.
  writeFileSync(join(folder, `${name}.prj`), WGS_84);
  return path;
}

/** Drops the files at `paths` on the middle of the window. */
export async function dropFiles(page: Page, paths: readonly string[]): Promise<void> {
  const session = await page.context().newCDPSession(page);
  const data = { items: [], files: [...paths], dragOperationsMask: 1 };
  for (const type of ['dragEnter', 'dragOver', 'drop'] as const) {
    await session.send('Input.dispatchDragEvent', { type, x: 600, y: 400, data });
  }
  await session.detach();
}

/** Makes a pack called `name` from the heights at `path` and opens it. */
export async function buildPack({ page, press }: Shell, path: string, name: string): Promise<void> {
  const dialog = page.getByRole('dialog', { name: 'New pack from files' });
  await dropFiles(page, [path]);
  await press(dialog.getByRole('button', { name: 'Next' }));
  await dialog.getByRole('textbox', { name: 'Name' }).fill(name);
  await press(dialog.getByRole('button', { name: 'Build pack' }));
  await press(dialog.getByRole('button', { name: 'Open pack' }));
  await expect(dialog).toBeHidden();
}
