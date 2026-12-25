import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Session } from 'electron';
import { afterAll, afterEach, expect, test, vi } from 'vitest';
import type { PageSetup } from './print-document.ts';
import { printDocument, printStyle } from './print-document.ts';
import { createPrintFiles } from './print-files.ts';
import { createPrintService } from './print-service.ts';
import { printWindowOptions } from './print-window-options.ts';
import type { PrintWindow } from './print-window.ts';

const folder = mkdtempSync(join(tmpdir(), 'print-'));
afterEach(() => {
  vi.useRealTimers();
});
afterAll(() => {
  rmSync(folder, { recursive: true, force: true });
});

const SETUP: PageSetup = { paper: 'a3', turn: 'wide', title: 'Χάρτης', language: 'el' };
const PAGE = '<svg xmlns="http://www.w3.org/2000/svg"/>';
const JPEG = new Uint8Array([0xff, 0xd8, 1]);

/** A service over a window that reads the document as Chromium would, once, and holds nothing else. */
function harness() {
  const refused = vi.fn();
  const files = createPrintFiles(refused);
  const shown: string[] = [];
  const window = {
    show: vi.fn((url: string) => {
      shown.push(url);
      return Promise.resolve();
    }),
    toPdf: vi.fn(() => Promise.resolve(new TextEncoder().encode('%PDF'))),
    toPrinter: vi.fn<PrintWindow['toPrinter']>(() => Promise.resolve({ sent: true, why: '' })),
    close: vi.fn(),
  };
  const openWindow = vi.fn((): PrintWindow => window);
  const target = join(folder, 'map.pdf');
  const chooseTarget = vi.fn((): Promise<string | null> => Promise.resolve(target));
  const failed = vi.fn();
  const fonts = () => Promise.resolve(new Map());
  const service = createPrintService({ files, openWindow, fonts, chooseTarget, failed });
  const get = (url: string) => files.answer({ method: 'GET', url });
  return { service, window, openWindow, chooseTarget, failed, shown, get, refused, target };
}

test(
  'the hidden window for printing runs no script, is sandboxed, has no preload and is never shown',
  { tags: ['security'] },
  () => {
    // SAFETY: the options only carry the session.
    const session = { name: 'print' } as unknown as Session;
    const { webPreferences, ...window } = printWindowOptions(session);
    expect(window).toEqual({ show: false, title: 'Miltiadis' });
    expect(webPreferences).toEqual({
      session,
      javascript: false,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      spellcheck: false,
      devTools: false,
      navigateOnDragDrop: false,
      experimentalFeatures: false,
    });
  },
);

test(
  'a title cannot leave its place in the document, and a file of a job is given once, under its own address only',
  { tags: ['security'] },
  () => {
    const setup = { ...SETUP, title: '</title><script>"&' };
    const document = printDocument(setup, [PAGE, PAGE]);
    expect(document).toContain('<title>&lt;/title&gt;&lt;script&gt;&quot;&amp;</title>');
    expect(document.split('<section>')).toHaveLength(3);
    expect(printStyle(SETUP)).toContain('@page{size:420mm 297mm;margin:0}');

    const refused = vi.fn();
    const files = createPrintFiles(refused);
    const file = { type: 'text/html; charset=utf-8', body: document } as const;
    const first = files.offer(new Map([['pages.html', file]]), 'pages.html');
    const second = files.offer(new Map([['pages.html', file]]), 'pages.html');
    const status = (url: string, method = 'GET'): number => files.answer({ method, url }).status;
    expect(first).not.toBe(second);
    for (const url of [first, 'app://bundle/index.html', `${second}?a`, `${second}/../x`]) {
      expect.soft(status(url), url).toBe(404);
    }
    expect(status(second, 'POST')).toBe(404);
    const answer = files.answer({ method: 'GET', url: second });
    expect(answer.status).toBe(200);
    const policy = answer.headers.get('Content-Security-Policy');
    expect(answer.headers.get('Cross-Origin-Opener-Policy')).toBe('same-origin');
    expect(policy).toMatch(
      /^default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'/,
    );
    expect(status(second), 'the same file again').toBe(404);
    expect(refused).toHaveBeenCalledTimes(6);
  },
);

test(
  'the pages of a job come in order and are saved or printed as often as asked; a cancelled job stops at once and closes its window',
  { tags: ['security'] },
  async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { service, window, openWindow, chooseTarget, failed, shown, get, target } = harness();
    const job = service.begin(SETUP);
    const page = { job, page: 1, svg: PAGE, pictures: [JPEG] };
    expect(await service.savePdf(job, 'Map')).toMatchObject({ error: 'print.no-job' });
    expect(service.addPage({ ...page, page: 2 })).toMatchObject({ error: 'print.no-job' });
    expect(service.addPage({ ...page, pictures: [new Uint8Array(3)] })).toMatchObject({
      error: 'print.failed',
    });
    expect(service.addPage(page)).toMatchObject({ ok: true });

    chooseTarget.mockResolvedValueOnce(null);
    expect(await service.savePdf(job, 'Map')).toEqual({ ok: true, value: false });
    expect(openWindow, 'nothing is laid out before there is a place').not.toHaveBeenCalled();
    expect(await service.savePdf(job, 'a/b')).toEqual({ ok: true, value: true });
    expect(chooseTarget).toHaveBeenLastCalledWith('a b.pdf');
    expect(readFileSync(target, 'utf8')).toBe('%PDF');
    expect(readdirSync(folder), 'nothing is left beside it').toEqual(['map.pdf']);
    const picture = get(shown[0]?.replace('pages.html', '1-1.jpg') ?? '');
    expect(new Uint8Array(await picture.arrayBuffer())).toEqual(JPEG);

    expect(await service.send(job)).toEqual({ ok: true, value: true });
    window.toPrinter.mockResolvedValueOnce({ sent: false, why: 'Print job canceled' });
    expect(await service.send(job)).toEqual({ ok: true, value: false });
    window.toPrinter.mockResolvedValueOnce({ sent: false, why: 'Failed to enumerate printers' });
    expect(await service.send(job)).toMatchObject({ error: 'print.no-printer' });
    expect(openWindow, 'one window for all of it').toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(30_000);
    expect(window.close).toHaveBeenCalledTimes(1);

    window.toPdf.mockRejectedValueOnce(new Error('/home/someone'));
    expect(await service.savePdf(job, 'Map')).toMatchObject({ error: 'print.failed' });
    expect(failed).toHaveBeenCalledTimes(1);

    window.toPrinter.mockReturnValueOnce(new Promise(() => undefined));
    const waiting = service.send(job);
    expect(await service.send(job)).toMatchObject({ error: 'print.busy' });
    await vi.waitFor(() => {
      expect(window.toPrinter).toHaveBeenCalledTimes(4);
    });
    service.cancel(job);
    expect(await waiting).toMatchObject({ error: 'user.cancelled' });
    expect(window.close).toHaveBeenCalledTimes(3);
    expect(await service.send(job)).toMatchObject({ error: 'print.no-job' });
  },
);
