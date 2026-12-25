/**
 * Reads PDF files through the closed-off window: pages, a small picture, and a page drawn for a sheet (M15-T05).
 *
 * @remarks
 * Owns: `createPdfReader`: opening the window when it is needed and ending it, checking what its page says, the
 * limits of a page, and drawing once more with smaller pictures when the memory does not reach.
 * Does not own: the window (`pdf-window.ts`), its files (`pdf-files.ts`) or the page (`../../pdf-page/`).
 * Runs in: Electron main. The window is passed in, so a test needs no Electron.
 *
 * SECURITY: the page may be in the hands of a hostile document, so its answers are parsed as strangers' data.
 *
 * The window ends as soon as a page is drawn: a large sheet leaves it with gigabytes.
 */
import { mkdir, readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { err, ok, SHEET_MAX_PX, type Result } from '@miltiadis/domain';
import * as z from 'zod/mini';
import { pagePixels, PDF_BLOCK_PX, type PdfPageApi } from '../../common/pdf-page.ts';
import type { SheetDrawing, SheetPage } from '../../ipc-contract/sheets.ts';
import { blockFile, type PdfFiles } from './pdf-files.ts';
import type { DrawnPage, PdfFault, PdfReader } from './pdf-reader.ts';
import type { PdfWindow } from './pdf-window.ts';

/** What the reader needs. */
export interface PdfReaderDeps {
  readonly files: PdfFiles;
  readonly openWindow: () => PdfWindow;
  /** A folder for the small pictures. */
  readonly previewFolder: string;
  /** The free memory of the computer, in bytes. */
  readonly freeMemory: () => number;
}

/** The longest side of the small picture, in pixels. */
const PREVIEW_PX = 1200;
/** The most pixels of a page: 400 megapixels, A0 at 400 dots for each inch. */
const MOST_PIXELS = 400_000_000;
/** With less than this free, photographs in a page are decoded at a smaller size from the start. */
const ROOMY_BYTES = 4 * 1024 ** 3;
/** The largest a photograph may then be, decoded. */
const SMALLER_PICTURE_BYTES = 64 * 1024 * 1024;
const NO_LIMIT = -1;
/** What a hostile or an endless list of layers is cut to. */
const MOST_LAYERS = 1000;

const Fault = z.strictObject({ fault: z.enum(['locked', 'damaged']) });
const Opened = z.strictObject({ pages: z.int().check(z.gte(1), z.lte(100_000)) });
const Side = z.number().check(z.gt(0), z.lte(1_000_000));
const Looked = z.strictObject({
  widthPt: Side,
  heightPt: Side,
  layers: z.array(z.strictObject({ id: z.string(), name: z.string(), isOn: z.boolean() })),
});
const Pixels = z.int().check(z.gte(1), z.lte(SHEET_MAX_PX));
const Drawn = z.strictObject({ widthPx: Pixels, heightPx: Pixels });

type PageFacts = Omit<SheetPage, 'outcome'>;
type Answer<T> = Promise<Result<T, PdfFault>>;

/** Makes the reader; no window is opened before the first file. */
export function createPdfReader(deps: PdfReaderDeps): PdfReader {
  const { files, openWindow, previewFolder, freeMemory } = deps;
  let path: string | null = null;
  let pages = 0;
  let window: PdfWindow | undefined;
  /** Ends what waits for the window. */
  let stopped = Promise.withResolvers<'cancelled'>();

  const endWindow = (): void => {
    files.takeBlocks(null);
    window?.close();
    window = undefined;
  };

  const stop = (): void => {
    endWindow();
    stopped.resolve('cancelled');
    stopped = Promise.withResolvers();
  };

  /** Calls the page and holds its answer to `schema`; `gone` when the window ended by itself. */
  const call = async <K extends keyof PdfPageApi, S extends z.ZodMiniType>(
    schema: S,
    name: K,
    ...args: Parameters<PdfPageApi[K]>
  ): Promise<Result<z.infer<S>, PdfFault | 'ended'>> => {
    const { promise: cancelled } = stopped;
    const at = (window ??= openWindow());
    const answered = at.call(name, ...args);
    // Of a window that is closed the call may fail or never answer; nobody waits for it then.
    answered.catch(() => undefined);
    let reply: unknown;
    try {
      const ended = at.gone.then(() => 'ended' as const);
      reply = await Promise.race([answered, cancelled, ended]);
    } catch {
      return err('failed');
    }
    if (reply === 'cancelled') return err('cancelled');
    if (reply === 'ended') {
      endWindow();
      return err('ended');
    }
    const fault = Fault.safeParse(reply);
    if (fault.success) return err(fault.data.fault);
    const parsed = schema.safeParse(reply);
    return parsed.success ? ok(parsed.data) : err('damaged');
  };

  /** Opens the document in a window that has none yet. */
  const openIn = async (mostPictureBytes: number): Promise<Result<null, PdfFault | 'ended'>> => {
    if (path === null) return err('gone');
    try {
      await stat(path);
    } catch {
      return err('gone');
    }
    files.setDocument(path);
    const opened = await call(Opened, 'open', mostPictureBytes);
    if (!opened.ok) return opened;
    ({ pages } = opened.value);
    return ok(null);
  };

  const limitNow = (): number => (freeMemory() < ROOMY_BYTES ? SMALLER_PICTURE_BYTES : NO_LIMIT);

  /** Runs `work` on the open document, and once more with smaller pictures when the memory did not reach. */
  const withDocument = async <T>(
    isFresh: boolean,
    work: (isReduced: boolean) => Promise<Result<T, PdfFault | 'ended'>>,
  ): Answer<T> => {
    if (isFresh) endWindow();
    for (const limit of new Set([limitNow(), SMALLER_PICTURE_BYTES])) {
      const opened = window === undefined ? await openIn(limit) : ok(null);
      const done = opened.ok ? await work(limit !== NO_LIMIT) : opened;
      if (done.ok) return done;
      if (done.error !== 'ended') return err(done.error);
    }
    return err('too-large');
  };

  const lookAt = async (
    page: number,
    layersOff: readonly string[] | null,
  ): Promise<Result<PageFacts, PdfFault | 'ended'>> => {
    await mkdir(previewFolder, { recursive: true });
    files.takeBlocks({ folder: previewFolder, mostBlocks: 1 });
    const looked = await call(Looked, 'look', page, layersOff, PREVIEW_PX);
    files.takeBlocks(null);
    if (!looked.ok) return looked;
    const picture = blockFile(previewFolder, 0);
    try {
      const { layers, ...size } = looked.value;
      const list = layers.slice(0, MOST_LAYERS);
      return ok({ ...size, layers: list, picture: new Uint8Array(await readFile(picture)) });
    } catch {
      return err('damaged');
    } finally {
      await rm(picture, { force: true });
    }
  };

  const draw = ({ page, dpi, layersOff }: SheetDrawing, folder: string): Answer<DrawnPage> =>
    // A window of its own, so that the limit is chosen by the memory that is free now.
    withDocument(true, async (isReduced) => {
      const looked = await lookAt(page, layersOff);
      if (!looked.ok) return looked;
      const sides = [looked.value.widthPt, looked.value.heightPt] as const;
      const [widthPx, heightPx] = [pagePixels(sides[0], dpi), pagePixels(sides[1], dpi)];
      if (Math.max(widthPx, heightPx) > SHEET_MAX_PX || widthPx * heightPx > MOST_PIXELS) {
        return err('too-large');
      }
      const [columns, rows] = [
        Math.ceil(widthPx / PDF_BLOCK_PX),
        Math.ceil(heightPx / PDF_BLOCK_PX),
      ];
      files.takeBlocks({ folder, mostBlocks: columns * rows });
      const drawn = await call(Drawn, 'draw', { page, dpi, layersOff });
      if (!drawn.ok) return drawn;
      if (drawn.value.widthPx !== widthPx || drawn.value.heightPx !== heightPx)
        return err('damaged');
      const parts = Array.from({ length: columns * rows }, (_, index) => {
        const [x, y] = [
          (index % columns) * PDF_BLOCK_PX,
          Math.floor(index / columns) * PDF_BLOCK_PX,
        ];
        return {
          path: blockFile(folder, index),
          driver: 'PNG',
          x,
          y,
          width: Math.min(PDF_BLOCK_PX, widthPx - x),
          height: Math.min(PDF_BLOCK_PX, heightPx - y),
        };
      });
      return ok({ size: [widthPx, heightPx], parts, isReduced });
    });

  return {
    async open(next) {
      stop();
      path = next;
      return withDocument(true, () => Promise.resolve(ok({ pages })));
    },
    look: (page, layersOff) => withDocument(false, () => lookAt(page, layersOff)),
    async draw(drawing, folder) {
      const drawn = await draw(drawing, folder);
      endWindow();
      return drawn;
    },
    stop,
    close() {
      stop();
      path = null;
      files.setDocument(null);
    },
  };
}

/** The folder of the small pictures below that of the maker. */
export const previewFolderIn = (filesFolder: string): string => join(filesFolder, 'preview');
