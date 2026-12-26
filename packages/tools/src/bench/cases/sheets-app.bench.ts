/**
 * What a large map sheet takes in the running application (M1 plan 5.6): the waits of the planner for a page
 * of A0 at 300 dots per inch and for a picture of 64 megapixels, and the memory of the hidden window that
 * draws a page. Playwright drives it (`packages/app/e2e/specs/bench/sheets.bench.ts`).
 *
 * The memory is the working set, the one figure that every system gives: it counts shared code too, so it is
 * above the private bytes that the budget is of.
 */
import type { MeasuredCase, Measurement } from '../registry.ts';
import { median } from '../stats.ts';
import { drive } from './drive.ts';
import { timedRun } from './m1-app.bench.ts';

const PAGE = 'sheet.import.a0-pdf-300dpi';
const PICTURE = 'sheet.import.png-64mpx';
const MEMORY = 'sheet.import.peak-private-bytes';

interface Import {
  readonly prepareS: number;
  readonly buildS: number;
  readonly memoryMiB: number;
}

export const sheetImportCase: MeasuredCase = {
  kind: 'measured',
  id: 'sheet.import',
  budgetIds: [PAGE, PICTURE, MEMORY],
  runtime: 'electron-renderer',
  kernelSet: 'none',
  processes: 1,
  measure(context) {
    const { env, id, checksum } = timedRun(context);
    // SAFETY: written by the spec of this repository just now, in this shape.
    const { runs } = drive(context.root, 'sheet-import', env) as {
      runs: readonly { readonly page: Import; readonly picture: Import }[];
    };
    const pages = runs.map(({ page }) => page);
    const pictures = runs.map(({ picture }) => picture);
    const memory = Math.max(...pages.map(({ memoryMiB }) => memoryMiB));
    const each = (of: readonly Import[]): string =>
      of.map(({ prepareS, buildS }) => `${prepareS.toFixed(1)} + ${buildS.toFixed(1)}`).join(', ');
    context.note(
      `sheet-import on ${id}: the page ${each(pages)} s, the picture ${each(pictures)} s, until it can be placed + until it lies on the map; the window that draws had ${memory.toFixed(0)} MiB at most`,
    );
    const common = { samples: runs.length, processRuns: runs.length, checksum, counters: {} };
    const time = (budgetId: string, of: readonly Import[]): Measurement => ({
      ...common,
      budgetId,
      value: median(of.map(({ prepareS, buildS }) => prepareS + buildS)),
      unit: 's',
    });
    return Promise.resolve([
      time(PAGE, pages),
      time(PICTURE, pictures),
      { ...common, budgetId: MEMORY, value: memory, unit: 'MiB' },
    ]);
  },
};
