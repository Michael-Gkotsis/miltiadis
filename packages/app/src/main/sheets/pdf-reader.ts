/**
 * What the maker of sheets asks of a reader of PDF files (M15-T05).
 *
 * @remarks
 * Owns: the port `PdfReader` and its answers.
 * Does not own: the closed-off window that reads (`pdf-window.ts`) or what becomes of a page
 * (`sheet-maker.ts`).
 * Runs in: Electron main. No imports of Electron, so a test needs none.
 */
import type { Result } from '@miltiadis/domain';
import type { SheetPart } from '@miltiadis/packs';
import type { SheetDrawing, SheetPage } from '../../ipc-contract/sheets.ts';

/** Why a PDF gave nothing. */
export type PdfFault = 'damaged' | 'locked' | 'too-large' | 'gone' | 'cancelled' | 'failed';

/** A page that was drawn: its size in pixels and the pictures that it is made of. */
export interface DrawnPage {
  readonly size: readonly [number, number];
  readonly parts: readonly SheetPart[];
  /** Whether photographs in it were made smaller for want of memory. */
  readonly isReduced: boolean;
}

/** Reads one PDF at a time. */
export interface PdfReader {
  /** Opens the file at `path` in place of the one before and says how many pages it has. */
  readonly open: (path: string) => Promise<Result<{ readonly pages: number }, PdfFault>>;
  /** One page small; with `layersOff` null its layers are as the file shows them. */
  readonly look: (
    page: number,
    layersOff: readonly string[] | null,
  ) => Promise<Result<Omit<SheetPage, 'outcome'>, PdfFault>>;
  /** Draws a page on white into pictures in `folder`, which is there and empty. */
  readonly draw: (drawing: SheetDrawing, folder: string) => Promise<Result<DrawnPage, PdfFault>>;
  /** Ends what is under way, with `cancelled`; the file stays the one that is read. */
  readonly stop: () => void;
  /** Stops and forgets the file. */
  readonly close: () => void;
}
