/**
 * The printed map, true to scale (`docs/plans/map-print.md`).
 *
 * @remarks
 * Owns: the public API of the `print-map` slice: the pages of a printed map and the pictures they need.
 * Its consumer is the print window (M02-T144).
 * Does not own: the division into sheets (`@miltiadis/domain`) or the PDF (main, over `shared/api`).
 * Runs in: Electron renderer.
 */
export type { PrintedMap, PrintedPack } from './lib/printed-map.ts';
export {
  overviewPage,
  overviewRect,
  sheetPage,
  type Overview,
  type PageMap,
  type PlacedPicture,
} from './lib/sheet-page.ts';
export { sheetPictures, type SheetPicture, type SheetPictures } from './lib/sheet-picture.ts';
