import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Session } from 'electron';
import { expect, onTestFinished, test } from 'vitest';
import type { PdfPageApi } from '../../common/pdf-page.ts';
import { createPdfFiles, type PdfRequest } from './pdf-files.ts';
import { pdfWindowOptions } from './pdf-window-options.ts';
import { createPdfReader } from './pdf-window-reader.ts';
import type { PdfWindow } from './pdf-window.ts';

function aFolder(): string {
  const folder = mkdtempSync(join(tmpdir(), 'miltiadis-pdf-'));
  onTestFinished(() => {
    rmSync(folder, { recursive: true, force: true });
  });
  return folder;
}

/** The start of a PNG of `side` pixels, which is all of it that is looked at, as `bytes` bytes. */
function png(side: number, bytes = 24): Buffer<ArrayBuffer> {
  const picture = Buffer.alloc(bytes);
  picture.write('89504e470d0a1a0a0000000d49484452', 'hex');
  picture.writeUInt32BE(side, 16);
  picture.writeUInt32BE(side, 20);
  return picture;
}
const post = (url: string, bytes: Buffer<ArrayBuffer>) => ({
  method: 'POST',
  url,
  body: new Blob([bytes]).stream(),
});
const get = (url: string) => ({ method: 'GET', url, body: null });

test(
  'the window for PDF files is closed off: no preload, and nothing but its own files and numbered blocks',
  { tags: ['security'] },
  async () => {
    const { show, webPreferences } = pdfWindowOptions({ name: 'pdf' } as unknown as Session);
    expect(show).toBe(false);
    expect(webPreferences).toMatchObject({
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      webviewTag: false,
    });
    expect(webPreferences).not.toHaveProperty('preload');

    const folder = aFolder();
    writeFileSync(join(folder, 'secret.json'), '{}');
    writeFileSync(join(folder, 'sheet.pdf'), '%PDF-1.7');
    let refused = 0;
    const files = createPdfFiles(folder, folder, () => (refused += 1));
    const ask = async (request: PdfRequest): Promise<number> =>
      (await files.answer(request)).status;
    const app = 'app://bundle';
    const wrong = [
      ...['/document.pdf', '/secret.json', '/assets/../secret.json', '/assets/%2e%2e/secret.json'],
      ...[
        '/pdf-data/../secret.json',
        '/pdf-data/x/../../secret.json',
        '/~pack/0123/basemap.pmtiles',
      ],
    ].map((path) => get(app + path));
    for (const request of [...wrong, get('https://example.com/'), post(`${app}/block/0`, png(9))]) {
      expect.soft(await ask(request), request.url).toBe(404);
    }
    expect(refused).toBe(wrong.length + 2);

    files.setDocument(join(folder, 'sheet.pdf'));
    const document = await files.answer(get(`${app}/document.pdf`));
    expect([document.status, await document.text()]).toEqual([200, '%PDF-1.7']);
    expect(document.headers.get('Content-Security-Policy')).toMatch(/^default-src 'none'/);

    const blocks = aFolder();
    files.takeBlocks({ folder: blocks, mostBlocks: 2 });
    const names = ['1', '2', '../1', '1.png', '-1'];
    const sent = names.map((name) => post(`${app}/block/${name}`, png(2048)));
    // Too long, too large, and a text by which GDAL would open another file.
    const text = Buffer.from('<VRTDataset rasterXSize="9" rasterYSize="9"></VRTDataset>');
    const odd = [png(9, 25 * 1024 * 1024), png(2049), text];
    const answers = await Promise.all(
      [...sent, ...odd.map((bytes) => post(`${app}/block/0`, bytes))].map(ask),
    );
    expect(answers).toEqual([204, 404, 404, 404, 404, 404, 404, 404]);
    expect(readdirSync(blocks)).toEqual(['1.png']);
  },
);

type Page = { readonly [K in keyof PdfPageApi]: (...args: never[]) => unknown };

/** A reader over windows whose page is `page`; `end` is what a window for want of memory does. */
function aReader(page: Partial<Page>, freeMemory = 8 * 1024 ** 3) {
  const folder = aFolder();
  const path = join(folder, 'sheet.pdf');
  writeFileSync(path, '%PDF-1.7');
  const files = createPdfFiles(folder, folder, () => undefined);
  const windows: { end: () => void; isClosed: boolean }[] = [];
  const calls: unknown[][] = [];
  const openWindow = (): PdfWindow => {
    const { promise: gone, resolve } = Promise.withResolvers<true>();
    const end = (): void => {
      resolve(true);
    };
    const window = { end, isClosed: false };
    windows.push(window);
    return {
      call: async (name, ...args) => {
        calls.push([name, ...args]);
        if (name === 'look') await files.answer(post('app://bundle/block/0', png(9)));
        const answer = page[name] as ((...list: unknown[]) => unknown) | undefined;
        return answer === undefined ? { pages: 2 } : answer(...args);
      },
      gone,
      close: () => void (window.isClosed = true),
    };
  };
  const previewFolder = join(folder, 'preview');
  const deps = { files, openWindow, previewFolder, freeMemory: () => freeMemory };
  return { reader: createPdfReader(deps), path, windows, calls, folder };
}

const A4 = { widthPt: 842, heightPt: 595, layers: [] };
const DRAWING = { page: 1, dpi: 300, layersOff: [] };

test('what the page of a hostile PDF says is not believed', { tags: ['security'] }, async () => {
  const answers: unknown[] = [null, 'text', { pages: 0 }, { pages: 1, path: '/x' }, { pages: 1e9 }];
  for (const answer of answers) {
    const { reader, path } = aReader({ open: () => answer });
    expect.soft(await reader.open(path)).toEqual({ ok: false, error: 'damaged' });
  }
  const locked = aReader({ open: () => ({ fault: 'locked' }) });
  expect(await locked.reader.open(locked.path)).toEqual({ ok: false, error: 'locked' });

  // Another size than the page has, which would name blocks that nobody drew.
  const odd = aReader({ look: () => A4, draw: () => ({ widthPx: 60_000, heightPx: 60_000 }) });
  await odd.reader.open(odd.path);
  expect(await odd.reader.draw(DRAWING, odd.folder)).toEqual({ ok: false, error: 'damaged' });
  const vast = aReader({ look: () => ({ ...A4, widthPt: 900_000 }) });
  await vast.reader.open(vast.path);
  expect(await vast.reader.draw(DRAWING, vast.folder)).toEqual({ ok: false, error: 'too-large' });
  expect(vast.calls.map(([name]) => name)).not.toContain('draw');
});

test(
  'a page is drawn once more with smaller photographs when the memory does not reach, and a stop ends it',
  { tags: ['format'] },
  async () => {
    let draws = 0;
    const made = aReader({
      look: () => A4,
      draw: () => {
        draws += 1;
        if (draws > 1) return { widthPx: 3509, heightPx: 2480 };
        made.windows.at(-1)?.end();
        return new Promise(() => undefined);
      },
    });
    const { reader, path, windows, calls, folder } = made;
    expect(await reader.open(path)).toEqual({ ok: true, value: { pages: 2 } });
    const drawn = await reader.draw(DRAWING, folder);
    expect(drawn).toMatchObject({ value: { size: [3509, 2480], isReduced: true } });
    const parts = drawn.ok ? drawn.value.parts : [];
    expect(parts.map(({ x, y, width, height }) => [x, y, width, height])).toEqual([
      [0, 0, 2048, 2048],
      [2048, 0, 1461, 2048],
      [0, 2048, 2048, 432],
      [2048, 2048, 1461, 432],
    ]);
    const limits = calls.filter(([name]) => name === 'open').map(([, limit]) => limit);
    expect(limits).toEqual([-1, -1, 64 * 1024 * 1024]);
    expect(windows.every(({ isClosed }) => isClosed)).toBe(true);

    const endless = aReader({ look: () => new Promise(() => undefined) });
    await endless.reader.open(endless.path);
    const looking = endless.reader.look(1, null);
    await expect.poll(() => endless.calls.at(-1)?.[0]).toBe('look');
    endless.reader.stop();
    expect(await looking).toEqual({ ok: false, error: 'cancelled' });
    expect(endless.windows.every(({ isClosed }) => isClosed)).toBe(true);
  },
);
