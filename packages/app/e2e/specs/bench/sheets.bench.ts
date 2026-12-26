/**
 * The figures of map sheets that `pnpm bench` takes from the running application (M1 plan 5.6): how long a
 * page of A0 at 300 dots per inch and a picture of 64 megapixels take, and the memory of the window that
 * draws a page.
 *
 * @remarks
 * Owns: driving the application and handing over the raw figures.
 * Does not own: the sheets (`fixtures/large-sheets.ts`), the statistics or the budgets (`@miltiadis/tools`).
 * Runs in: Node 24 (Playwright's runner), only in the `bench` project.
 *
 * A time is that of both waits of the planner: from "Next: place it" until the sheet can be placed, and from
 * "Put on the map" until it lies there. It asserts that the work was done, never how fast.
 */
import { cpSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Shell } from '../../fixtures/app.ts';
import {
  choose,
  forgetPack,
  handOver,
  openPack,
  PACK,
  packOf,
  resize,
} from '../../fixtures/bench.ts';
import { writeLargePdf, writeLargePng } from '../../fixtures/large-sheets.ts';
import { showPanel } from '../../fixtures/pack.ts';

const LAUNCHES = 3;
const LONGEST_MS = 400_000;
const SAMPLE_MS = 250;
/** Between places at 0.3 and 0.7 of the height of A0 at 1:50 000, which is 59.4 km. */
const BETWEEN_M = 23_780;

/** The most memory of the processes that are no window of the person, until `stop` is asked. UNITS: MiB. */
function watchMemory({ app }: Shell): () => Promise<number> {
  let most = 0;
  const until = new AbortController();
  const watch = (async () => {
    while (!until.signal.aborted) {
      const now = await app.evaluate(({ app: main, BrowserWindow }) => {
        // The hidden window is no `BrowserWindow` that is visible.
        const shown = BrowserWindow.getAllWindows()
          .filter((window) => window.isVisible())
          .map((window) => window.webContents.getOSProcessId());
        return main
          .getAppMetrics()
          .filter(({ type, pid }) => type === 'Tab' && !shown.includes(pid))
          .reduce((sum, { memory }) => sum + memory.workingSetSize, 0);
      });
      most = Math.max(most, now / 1024);
      await new Promise((resolve) => setTimeout(resolve, SAMPLE_MS));
    }
  })();
  return async () => {
    until.abort();
    await watch;
    return most;
  };
}

/** Imports the sheet in `path` and gives the two waits in seconds and the memory of the hidden window. */
async function importSheet(shell: Shell, path: string, isPage: boolean) {
  const { page, press, pressAt } = shell;
  const window = page.getByRole('dialog', { name: 'Import map sheet' });
  await showPanel(shell, 'Layers');
  await press(page.getByRole('button', { name: 'Import map sheet…' }));
  await choose(shell, path);
  await press(window.getByRole('button', { name: 'Choose a file…' }));
  const go = window.getByRole('button', { name: 'Next: place it' });
  await expect(go).toBeEnabled({ timeout: LONGEST_MS });
  const stop = watchMemory(shell);
  const paper = window.getByRole('application', { name: /^The sheet/ });
  let from = performance.now();
  await press(go);
  await expect(paper).toBeVisible({ timeout: LONGEST_MS });
  const prepareS = (performance.now() - from) / 1000;
  const memoryMiB = await stop();
  if (isPage) {
    const box = await paper.boundingBox();
    if (box === null) throw new Error('bench: the sheet has no place');
    const { frame } = packOf(PACK);
    const [e, n] = [frame.originEastingM, frame.originNorthingM];
    const fields = window.getByRole('textbox', { name: /^Place of point/ });
    await pressAt({ x: box.x + box.width / 2, y: box.y + box.height * 0.3 });
    await fields.last().fill(`${String(e)} ${String(n + BETWEEN_M)}`);
    await pressAt({ x: box.x + box.width / 2, y: box.y + box.height * 0.7 });
    await fields.last().fill(`${String(e)} ${String(n)}`);
  }
  const build = window.getByRole('button', { name: 'Put on the map' });
  await expect(build).toBeEnabled();
  from = performance.now();
  await press(build);
  await expect(window).toHaveCount(0, { timeout: LONGEST_MS });
  return { prepareS, buildS: (performance.now() - from) / 1000, memoryMiB };
}

test('bench sheet-import: a large page and a large picture come onto the map @exit:M02-X06', async ({
  launch,
}) => {
  test.setTimeout(LAUNCHES * 2 * LONGEST_MS);
  const { frame } = packOf(PACK);
  const runs = [];
  for (let run = 0; run < LAUNCHES; run += 1) {
    // The project of the run before opens its pack again.
    const shell = await launch({ reopensPack: run > 0 });
    const files = join(shell.userData, '..');
    // Sheets are kept beside their pack, so the bench has one of its own.
    const own = join(files, `bench-${String(run)}.tpack`);
    cpSync(PACK, own, { recursive: true });
    const [page, picture] = [join(files, 'large.pdf'), join(files, 'large.png')];
    writeLargePdf(page);
    writeLargePng(picture, [frame.originEastingM, frame.originNorthingM]);
    await resize(shell);
    await openPack(shell, own);
    const ofPage = await importSheet(shell, page, true);
    const ofPicture = await importSheet(shell, picture, false);
    await expect(
      shell.page.getByRole('list', { name: 'Map sheets' }).getByRole('listitem'),
    ).toHaveCount(2);
    runs.push({ page: ofPage, picture: ofPicture });
    await shell.quit();
  }
  handOver({ runs });
});
