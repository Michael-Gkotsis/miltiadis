/**
 * The hidden window that reads PDF files (M15-T05).
 *
 * @remarks
 * Owns: its session and its life, and calling the functions of its page.
 * Does not own: its options (`pdf-window-options.ts`), what its session answers (`pdf-files.ts`), what is asked
 * (`pdf-window-reader.ts`) or the lock-down that every page has (`../security/lockdown.ts`).
 * Runs in: Electron main.
 *
 * SECURITY: the second exception to the rule of one window (STD-SEC-01). It runs the one reader of PDF files
 * on documents of other people, so it is sandboxed, has no preload and no channel, and its session lives in
 * memory and is answered by `pdf-files.ts` alone. A change of its options is a security change and needs the
 * owner.
 */
import { BrowserWindow, session, type Session } from 'electron';
import { PDF_PAGE_FILES, type PdfPageApi } from '../../common/pdf-page.ts';
import { APP_ORIGIN, APP_SCHEME } from '../protocol/scheme.ts';
import { lockSession } from '../security/lockdown.ts';
import type { PdfFiles } from './pdf-files.ts';
import { pdfWindowOptions } from './pdf-window-options.ts';

/** A window whose page is loaded. */
export interface PdfWindow {
  /** Calls a function of the page. SECURITY: the answer is what the page says; the caller checks it. */
  readonly call: <K extends keyof PdfPageApi>(
    name: K,
    ...args: Parameters<PdfPageApi[K]>
  ) => Promise<unknown>;
  /** Settles when the process of the window ended by itself, as it does for want of memory. */
  readonly gone: Promise<true>;
  readonly close: () => void;
}

/** Makes the function that opens the window; its session is made with the first one. */
export function createPdfWindows(
  files: PdfFiles,
  onBlocked: (url: string) => void,
): () => PdfWindow {
  let pdfSession: Session | undefined;
  const sessionOf = (): Session => {
    if (pdfSession !== undefined) return pdfSession;
    // No "persist:" in the name, so nothing of a document is written to the disk.
    pdfSession = session.fromPartition('pdf', { cache: false });
    lockSession(pdfSession, { onBlocked });
    pdfSession.protocol.handle(APP_SCHEME, (request) => files.answer(request));
    return pdfSession;
  };
  return () => {
    const window = new BrowserWindow(pdfWindowOptions(sessionOf()));
    const contents = window.webContents;
    const loaded = window.loadURL(`${APP_ORIGIN}${PDF_PAGE_FILES.page}`);
    loaded.catch(() => undefined);
    const { promise: gone, resolve } = Promise.withResolvers<true>();
    contents.once('render-process-gone', () => {
      resolve(true);
    });
    return {
      async call(name, ...args) {
        await loaded;
        const list = args.map((value) => JSON.stringify(value)).join(',');
        const answer: unknown = await contents.executeJavaScript(
          `globalThis.pdfPage.${name}(${list})`,
        );
        return answer;
      },
      gone,
      close: () => {
        if (!window.isDestroyed()) window.destroy();
      },
    };
  };
}
