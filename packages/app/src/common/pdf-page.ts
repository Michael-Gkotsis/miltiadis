/**
 * What main asks of the page in the closed-off window that reads PDF files, and the page's answers (M15-T05).
 *
 * @remarks
 * Owns: `PdfPageApi`, the addresses of its files, and the size of a block.
 * Does not own: the page (`../pdf-page/`) or main's side (`../main/sheets/`), which checks every answer.
 * Runs in: Electron main and the page of that window. No imports.
 *
 * Main calls the functions by `executeJavaScript`, so the window needs no preload and no channel.
 */

/** Where the page finds its files, below the one origin of its session. */
export const PDF_PAGE_FILES = {
  page: '/pdf-page.html',
  script: '/assets/pdf-page.js',
  document: '/document.pdf',
  /** The character maps, fonts and decoders of the reader. */
  data: '/pdf-data/',
  /** Where the page sends the picture of a block, with its number at the end. */
  block: '/block/',
} as const;

/** The edge of a block, in pixels: a page is drawn in pieces, because a canvas has a largest size. */
export const PDF_BLOCK_PX = 2048;

/** What the drawing of one page takes. */
export interface PdfPageDrawing {
  readonly page: number;
  readonly dpi: number;
  /** The layers that are left out, by their ids; null for what the file itself shows. */
  readonly layersOff: readonly string[] | null;
}

/** Why the page gives nothing. */
export interface PdfPageFault {
  readonly fault: 'locked' | 'damaged';
}

/** The functions of the page, at `globalThis.pdfPage`. */
export interface PdfPageApi {
  /**
   * Opens the document. A picture in it may take `mostPictureBytes` once it is decoded, and is made smaller
   * when it is larger; -1 is no limit.
   */
  readonly open: (mostPictureBytes: number) => Promise<{ readonly pages: number } | PdfPageFault>;
  /** The size and the layers of a page, and a small picture of it, which is sent as block 0. */
  readonly look: (
    page: number,
    layersOff: readonly string[] | null,
    longestPx: number,
  ) => Promise<
    | {
        readonly widthPt: number;
        readonly heightPt: number;
        readonly layers: readonly {
          readonly id: string;
          readonly name: string;
          readonly isOn: boolean;
        }[];
      }
    | PdfPageFault
  >;
  /** Draws a page on white; sends its blocks row by row from the upper left. Answers the size in pixels. */
  readonly draw: (
    drawing: PdfPageDrawing,
  ) => Promise<{ readonly widthPx: number; readonly heightPx: number } | PdfPageFault>;
}

/** The size in pixels of a page of `points` (1/72 inch) at `dpi`. */
export const pagePixels = (points: number, dpi: number): number =>
  Math.max(1, Math.ceil((points * dpi) / 72 - 1e-6));
