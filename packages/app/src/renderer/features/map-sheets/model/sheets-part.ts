/**
 * Which map sheets a project shows, as a part of it, in the entry `sheets.json` (M15-T12).
 *
 * @remarks
 * Owns: `SHEETS_PART`.
 * Does not own: the shape of the entry (`@miltiadis/domain`) or the sheets themselves, which lie beside
 * their pack: a project only says which of them it shows, and how.
 * Runs in: Electron renderer, without the DOM.
 */
import { ok, parseProjectSheets, projectSheetsEntry, type ShownSheet } from '@miltiadis/domain';
import type { ProjectPart } from '@/entities/map-project/index.ts';

export interface SheetsInProject {
  /** Whether the map shows sheets at all. */
  readonly isShown: boolean;
  /** The topmost first. */
  readonly sheets: readonly ShownSheet[];
}

export const SHEETS_PART: ProjectPart<SheetsInProject> = {
  path: 'sheets.json',
  empty: { isShown: true, sheets: [] },
  write: ({ isShown, sheets }) =>
    isShown && sheets.length === 0
      ? null
      : projectSheetsEntry({
          kind: 'project-sheets',
          schemaVersion: 1,
          isShown,
          sheets: [...sheets],
        }),
  read(data) {
    const read = parseProjectSheets(data);
    if (!read.ok) return read;
    const { isShown, sheets } = read.value;
    return ok({ isShown, sheets });
  },
};
