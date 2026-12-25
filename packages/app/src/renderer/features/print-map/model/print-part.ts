/**
 * What the print window was set to, as a part of the project (`docs/plans/map-print.md`; the entry
 * `print.json`).
 *
 * @remarks
 * Owns: `PRINT_PART`.
 * Does not own: the shape of the entry (`@miltiadis/domain`) or changing the settings (`print-session.ts`).
 * Runs in: Electron renderer, without the DOM.
 */
import {
  parseProjectPrint,
  projectPrintEntry,
  type DataError,
  type PrintSettings,
  type Result,
} from '@miltiadis/domain';
import type { ProjectPart } from '@/entities/map-project/index.ts';

/** Null until the print window was open for the first time. */
export const PRINT_PART: ProjectPart<PrintSettings | null> = {
  path: 'print.json',
  empty: null,
  write: (settings) => settings && projectPrintEntry(settings),
  read: (data): Result<PrintSettings, DataError> => parseProjectPrint(data),
  // How a map is printed is no work on the map, so an undo leaves it.
  settle: (_restored, present) => present,
};
