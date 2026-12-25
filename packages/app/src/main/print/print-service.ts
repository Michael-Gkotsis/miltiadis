/**
 * The jobs of the print channels: collecting pages, then a PDF or the printer (ADR-0083).
 *
 * @remarks
 * Owns: the one job and its order of steps, what refuses a step, and how long the hidden window lives.
 * Does not own: the window (`print-window.ts`), the document (`print-document.ts`), the save dialog (the
 * composition root) or the channels (`../ipc/handlers/print.ts`).
 * Runs in: Electron main. The window and the disk are passed in, so a test needs no Electron.
 *
 * A job stays until it is cancelled or another begins, so that the same pages can be saved and printed. The
 * window ends some time after its last use: it costs about 100 MB.
 */
import { randomBytes } from 'node:crypto';
import { rename, rm, writeFile } from 'node:fs/promises';
import { err, ok, type Result } from '@miltiadis/domain';
import type { PrintErrorCode } from '../../ipc-contract/errors.ts';
import { pictureName } from '../../ipc-contract/print.ts';
import { fileNameOf } from '../export/save-file.ts';
import { printDocument, printStyle, STYLE_FILE, type PageSetup } from './print-document.ts';
import type { PrintFile, PrintFiles } from './print-files.ts';
import type { PrintWindow } from './print-window.ts';

/** How long the hidden window stays after its last use. */
const WINDOW_STAYS_MS = 30_000;
const DOCUMENT_FILE = 'pages.html';
/** What Electron says when the person closed the print dialog. */
const DIALOG_CANCELLED = 'Print job canceled';

/** One page as the renderer hands it over. */
export interface PageRequest {
  readonly job: string;
  readonly page: number;
  readonly svg: string;
  readonly pictures: readonly Uint8Array[];
}

export interface PrintServiceDeps {
  readonly files: PrintFiles;
  readonly openWindow: () => PrintWindow;
  /** The bundled fonts, by the names that the style sheet uses. */
  readonly fonts: () => Promise<ReadonlyMap<string, PrintFile>>;
  /** Asks the person where to save; `null` when they cancel. */
  readonly chooseTarget: (suggestedName: string) => Promise<string | null>;
  /** Hears why pages were not laid out or not written; the reply says only that. */
  readonly failed: (error: unknown) => void;
}

type Answer<T> = Promise<Result<T, PrintErrorCode>>;

export interface PrintService {
  readonly begin: (setup: PageSetup) => string;
  readonly addPage: (page: PageRequest) => Result<void, PrintErrorCode>;
  /** Asks where, lays the pages out and writes the PDF; false when the person cancelled the dialog. */
  readonly savePdf: (job: string, name: string) => Answer<boolean>;
  /** Lays the pages out and opens the print dialog; false when the person cancelled it. */
  readonly send: (job: string) => Answer<boolean>;
  readonly cancel: (job: string) => void;
  /** Gives up the job and closes the window, which would keep the application from ending. */
  readonly close: () => void;
}

interface Job {
  readonly id: string;
  readonly setup: PageSetup;
  readonly pages: string[];
  readonly pictures: Map<string, PrintFile>;
  /** Settles when the job is given up, also while Electron still works on it. */
  readonly givenUp: Promise<'given-up'>;
  readonly giveUp: () => void;
  busy: boolean;
}

function newJob(setup: PageSetup): Job {
  const { promise, resolve } = Promise.withResolvers<'given-up'>();
  return {
    id: randomBytes(16).toString('hex'),
    setup,
    pages: [],
    pictures: new Map(),
    givenUp: promise,
    giveUp: () => {
      resolve('given-up');
    },
    busy: false,
  };
}

/** What `bytes` are by how they begin; null for anything that a page may not show. */
function pictureType(bytes: Uint8Array): 'image/jpeg' | 'image/png' | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'image/jpeg';
  return bytes[0] === 0x89 && bytes[1] === 0x50 ? 'image/png' : null;
}

/** Makes the service; nothing is opened before the first job is saved or printed. */
export function createPrintService(deps: PrintServiceDeps): PrintService {
  let current: Job | undefined;
  let window: PrintWindow | undefined;
  let idle: NodeJS.Timeout | undefined;

  const closeWindow = (): void => {
    clearTimeout(idle);
    deps.files.clear();
    window?.close();
    window = undefined;
  };

  const giveUp = (): void => {
    if (current === undefined) return;
    // A window that still works for this job is of no use to the next one.
    if (current.busy) closeWindow();
    current.giveUp();
    current = undefined;
  };

  /** Loads the pages of `job` into the hidden window. */
  const layOut = async (job: Job): Promise<PrintWindow> => {
    const { setup, pages, pictures } = job;
    const files = new Map<string, PrintFile>([
      ...(await deps.fonts()),
      ...pictures,
      [STYLE_FILE, { type: 'text/css; charset=utf-8', body: printStyle(setup) }],
      [DOCUMENT_FILE, { type: 'text/html; charset=utf-8', body: printDocument(setup, pages) }],
    ]);
    if (current !== job) throw new Error('print.given-up');
    window ??= deps.openWindow();
    await window.show(deps.files.offer(files, DOCUMENT_FILE));
    return window;
  };

  /** Runs one step of the job `id`, alone, and starts the clock of the window after it. */
  const run = async <T>(id: string, step: (job: Job) => Answer<T>): Answer<T> => {
    const job = current;
    if (job?.id !== id || job.pages.length === 0) return err('print.no-job');
    if (job.busy) return err('print.busy');
    job.busy = true;
    clearTimeout(idle);
    const work = step(job);
    // Closing the window lets the work of a job that was given up fail; nobody waits for it any more.
    work.catch(() => undefined);
    try {
      const done = await Promise.race([work, job.givenUp]);
      return done === 'given-up' ? err('user.cancelled') : done;
    } catch (error) {
      deps.failed(error);
      // Such a window may be beyond use.
      if (current === job) closeWindow();
      return err('print.failed');
    } finally {
      job.busy = false;
      if (current === job && window !== undefined) idle = setTimeout(closeWindow, WINDOW_STAYS_MS);
    }
  };

  return {
    begin(setup) {
      giveUp();
      current = newJob(setup);
      return current.id;
    },
    addPage({ job: id, page, svg, pictures }) {
      if (current?.id !== id || page !== current.pages.length + 1) return err('print.no-job');
      if (current.busy) return err('print.busy');
      const files = pictures.flatMap((bytes): PrintFile[] => {
        const type = pictureType(bytes);
        // A copy of its own: what comes over IPC may lie in a buffer that is shared with other messages.
        return type === null ? [] : [{ type, body: new Uint8Array(bytes) }];
      });
      if (files.length < pictures.length) return err('print.failed');
      current.pages.push(svg);
      for (const [i, file] of files.entries()) current.pictures.set(pictureName(page, i + 1), file);
      return ok(undefined);
    },
    savePdf: (id, name) =>
      run(id, async (job) => {
        const target = await deps.chooseTarget(fileNameOf(name, 'pdf'));
        if (target === null || current !== job) return ok(false);
        const pdf = await (await layOut(job)).toPdf();
        if (current !== job) return ok(false);
        // Written beside the target, so that an older file stays whole until the new one is.
        const part = `${target}.${job.id}.tmp`;
        try {
          await writeFile(part, pdf);
          if (current !== job) return ok(false);
          await rename(part, target);
          return ok(true);
        } finally {
          await rm(part, { force: true });
        }
      }),
    send: (id) =>
      run(id, async (job) => {
        const { sent, why } = await (await layOut(job)).toPrinter(job.setup);
        return sent || why === DIALOG_CANCELLED ? ok(sent) : err('print.no-printer');
      }),
    cancel(id) {
      if (current?.id === id) giveUp();
    },
    close() {
      giveUp();
      closeWindow();
    },
  };
}
