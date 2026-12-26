/**
 * The page of the closed-off window that reads PDF files with pdf.js (M15-T05).
 *
 * @remarks
 * Owns: opening the one document of its session, its layers, and drawing a page on white in blocks.
 * Does not own: who may ask and what becomes of the blocks (`../main/sheets/pdf-window-reader.ts`), or the
 * limits of the window (`../main/sheets/pdf-window.ts`).
 * Runs in: a hidden, sandboxed renderer of its own, without a preload, whose session answers for the files of
 * `../common/pdf-page.ts` alone.
 *
 * SECURITY: the document may be hostile. Scripts, forms and annotations of a PDF are never run or drawn, and
 * the fonts of the computer are not used. This page can reach neither the application nor a file.
 *
 * A page is drawn on white: a sheet whose colours multiply with what lies below comes out black on nothing.
 */
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  pagePixels,
  PDF_BLOCK_PX,
  PDF_PAGE_FILES,
  type PdfPageApi,
  type PdfPageFault,
} from '../common/pdf-page.ts';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

let document_: pdfjs.PDFDocumentProxy | undefined;

function opened(): pdfjs.PDFDocumentProxy {
  if (document_ === undefined) throw new Error('pdf-page.not-open');
  return document_;
}

/** Runs `work`; what pdf.js throws for a document becomes a fault. */
async function orFault<T>(work: () => Promise<T>): Promise<T | PdfPageFault> {
  try {
    return await work();
  } catch (error) {
    const isLocked = error instanceof Error && error.name === 'PasswordException';
    return { fault: isLocked ? 'locked' : 'damaged' };
  }
}

type Layers = Awaited<ReturnType<pdfjs.PDFDocumentProxy['getOptionalContentConfig']>>;

/** The layers as the file shows them, or without those of `layersOff`. */
async function layersOf(layersOff: readonly string[] | null): Promise<Layers> {
  const layers = await opened().getOptionalContentConfig({ intent: 'display' });
  if (layersOff === null) return layers;
  const off = new Set(layersOff);
  // Each by itself: a group in which one layer switches off the others would undo the planner's choice.
  for (const [id] of layers as Iterable<[string, unknown]>)
    layers.setVisibility(id, !off.has(id), false);
  return layers;
}

/** Draws one part of a page and sends it to main as the block `index`. */
async function sendPart(
  page: pdfjs.PDFPageProxy,
  layers: Layers,
  scale: number,
  part: { x: number; y: number; width: number; height: number },
  index: number,
): Promise<void> {
  const canvas = document.createElement('canvas');
  canvas.width = part.width;
  canvas.height = part.height;
  await page.render({
    canvas,
    viewport: page.getViewport({ scale, offsetX: -part.x, offsetY: -part.y }),
    annotationMode: pdfjs.AnnotationMode.DISABLE,
    optionalContentConfigPromise: Promise.resolve(layers),
    background: 'rgb(255,255,255)',
  }).promise;
  const picture = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/png');
  });
  // Gives the memory back now and not when the canvas is collected.
  canvas.width = 0;
  if (picture === null) throw new Error('pdf-page.no-picture');
  const sent = await fetch(`${PDF_PAGE_FILES.block}${String(index)}`, {
    method: 'POST',
    body: picture,
  });
  if (!sent.ok) throw new Error('pdf-page.not-taken');
}

const api: PdfPageApi = {
  open: (mostPictureBytes) =>
    orFault(async () => {
      const data = PDF_PAGE_FILES.data;
      document_ = await pdfjs.getDocument({
        url: PDF_PAGE_FILES.document,
        disableRange: true,
        enableXfa: false,
        useSystemFonts: false,
        cMapUrl: `${data}cmaps/`,
        cMapPacked: true,
        standardFontDataUrl: `${data}standard_fonts/`,
        wasmUrl: `${data}wasm/`,
        iccUrl: `${data}iccs/`,
        enableHWA: false,
        canvasMaxAreaInBytes: mostPictureBytes,
        verbosity: pdfjs.VerbosityLevel.ERRORS,
      }).promise;
      return { pages: document_.numPages };
    }),

  look: (number, layersOff, longestPx) =>
    orFault(async () => {
      const page = await opened().getPage(number);
      const layers = await layersOf(layersOff);
      const { width: widthPt, height: heightPt } = page.getViewport({ scale: 1 });
      const scale = longestPx / Math.max(widthPt, heightPt);
      const [width, height] = [widthPt, heightPt].map((side) =>
        Math.max(1, Math.round(side * scale)),
      ) as [number, number];
      await sendPart(page, layers, scale, { x: 0, y: 0, width, height }, 0);
      const list = [...(layers as Iterable<[string, { name: unknown; visible: boolean }]>)].map(
        ([id, { name, visible }]) => ({
          id,
          name: typeof name === 'string' ? name : '',
          isOn: visible,
        }),
      );
      return { widthPt, heightPt, layers: list };
    }),

  draw: ({ page: number, dpi, layersOff }) =>
    orFault(async () => {
      const page = await opened().getPage(number);
      const layers = await layersOf(layersOff);
      const { width: widthPt, height: heightPt } = page.getViewport({ scale: 1 });
      const [widthPx, heightPx] = [pagePixels(widthPt, dpi), pagePixels(heightPt, dpi)];
      let index = 0;
      for (let y = 0; y < heightPx; y += PDF_BLOCK_PX) {
        for (let x = 0; x < widthPx; x += PDF_BLOCK_PX) {
          const width = Math.min(PDF_BLOCK_PX, widthPx - x);
          const height = Math.min(PDF_BLOCK_PX, heightPx - y);
          await sendPart(page, layers, dpi / 72, { x, y, width, height }, index);
          index += 1;
        }
      }
      return { widthPx, heightPx };
    }),
};

Object.assign(globalThis, { pdfPage: api });
