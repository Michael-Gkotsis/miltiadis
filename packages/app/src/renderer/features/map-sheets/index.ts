/**
 * Map sheets that lie over the map: importing one, placing it, the list of them and their share in a
 * project (M15).
 *
 * @remarks
 * Owns: the public API of the `map-sheets` slice.
 * Does not own: drawing them (`shared/map-adapter`), reading and building them (main), or where the list
 * stands (`widgets/side-panel`).
 * Runs in: Electron renderer, in the chunk of the workspace's parts.
 */
export { createMapSheets, type MapSheets } from './model/map-sheets.ts';
export { createPlacing, type Placing } from './model/placing.ts';
export { SHEETS_PART } from './model/sheets-part.ts';
export { SheetsPart } from './ui/sheets-part.tsx';
export { SheetsStatus } from './ui/sheets-status.tsx';
