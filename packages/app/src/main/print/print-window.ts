/**
 * The hidden window in which pages are laid out (ADR-0083).
 *
 * @remarks
 * Owns: its options, its session, and turning a document into a PDF or into a job of the system's printer.
 * Does not own: the document (`print-document.ts`), who may ask for it and when the window ends
 * (`print-service.ts`), or the lock-down that every page has (`../security/lockdown.ts`).
 * Runs in: Electron main.
 *
 * SECURITY: an exception to the rule of one window (STD-SEC-01). It is never shown, is sandboxed and runs no
 * script, has no preload, and its session lives in memory and is answered by `print-files.ts` alone. A change
 * of its options is a security change and needs the owner.
 */
import {
  BrowserWindow,
  session,
  type BrowserWindowConstructorOptions,
  type Session,
  type WebContentsPrintOptions,
} from 'electron';
import { APP_SCHEME } from '../protocol/scheme.ts';
import { lockSession } from '../security/lockdown.ts';
import type { PageSetup } from './print-document.ts';
import type { PrintFiles } from './print-files.ts';
import { printWindowOptions } from './print-window-options.ts';

/** What the print service needs of the window. */
export interface PrintWindow {
  /** Loads the document at `url`, with its fonts and pictures. */
  readonly show: (url: string) => Promise<void>;
  readonly toPdf: () => Promise<Uint8Array>;
  /** Opens the print dialog of the system; answers what Electron calls the reason when nothing was sent. */
  readonly toPrinter: (
    setup: PageSetup,
  ) => Promise<{ readonly sent: boolean; readonly why: string }>;
  readonly close: () => void;
}

/** Makes the function that opens the hidden window; its session is made with the first one. */
export function createPrintWindows(
  files: PrintFiles,
  onBlocked: (url: string) => void,
): () => PrintWindow {
  let printSession: Session | undefined;
  const sessionOf = (): Session => {
    if (printSession !== undefined) return printSession;
    // No "persist:" in the name, so nothing of a page is written to the disk.
    printSession = session.fromPartition('print', { cache: false });
    lockSession(printSession, { onBlocked });
    printSession.protocol.handle(APP_SCHEME, (request) => files.answer(request));
    return printSession;
  };
  return () => openPrintWindow(printWindowOptions(sessionOf()));
}

function openPrintWindow(options: BrowserWindowConstructorOptions): PrintWindow {
  const window = new BrowserWindow(options);
  const contents = window.webContents;
  return {
    show: (url) => window.loadURL(url),
    toPdf: () => contents.printToPDF({ printBackground: true, preferCSSPageSize: true }),
    toPrinter: ({ paper, turn }) => {
      const job: WebContentsPrintOptions = {
        silent: false,
        printBackground: true,
        margins: { marginType: 'none' },
        pageSize: paper === 'a4' ? 'A4' : 'A3',
        landscape: turn === 'wide',
        scaleFactor: 100,
      };
      return new Promise((resolve) => {
        contents.print(job, (sent, why) => {
          resolve({ sent, why });
        });
      });
    },
    close: () => {
      if (!window.isDestroyed()) window.destroy();
    },
  };
}
