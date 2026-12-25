/**
 * The printed map, true to scale (`docs/plans/map-print.md`).
 *
 * @remarks
 * Owns: the public API of the `print-map` slice: the session of the print window, what a project saves of it,
 * the window, and its entry in the menu "Export".
 * Does not own: the division into sheets (`@miltiadis/domain`), the PDF and the printer (main, over
 * `shared/api`) or where the window is opened (`widgets/top-bar`).
 * Runs in: Electron renderer.
 */
export { PRINT_PART } from './model/print-part.ts';
export { createPrintSession, type PrintSession } from './model/print-session.ts';
export { PrintWindow } from './ui/print-window.tsx';
export { usePrintItem } from './ui/use-print-item.ts';
