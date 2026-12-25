/**
 * The map sheets of a project held against those that lie beside the open pack (M15-T12).
 *
 * @remarks
 * Owns: `sheetRows`: which sheet of the pack each entry of the project means, and which are missing; and
 * which of them the map shows, with their sources and markings.
 * Does not own: the entries (`../model/sheets-part.ts`) or the sheets (`entities/terrain-pack`).
 * Runs in: Electron renderer, without the DOM.
 *
 * A pack numbers its sheets itself. On another computer the same file can therefore have another number,
 * and the number of the project can be that of another sheet: the SHA-256 of the file says what is meant.
 */
import type { MapSheet, ShownSheet } from '@miltiadis/domain';

/** A line of the list. */
export interface SheetRow {
  /** How the project shows it, with the number that the sheet has beside this pack. */
  readonly shown: ShownSheet;
  /** Null for one that is missing beside the open pack. */
  readonly sheet: MapSheet | null;
}

/** How a sheet is listed that the project says nothing of. */
export const newEntry = (sheet: MapSheet, isShown: boolean): ShownSheet => ({
  ...{ sheetId: sheet.sheetId, sha256: sheet.file.sha256, name: sheet.name },
  ...{ isShown, strengthPct: 100 },
  // Through a drawing whose white is clear the map is meant to be seen.
  hidesMap: !sheet.isWhiteClear,
});

/** The entries of the project, topmost first, and after them the sheets of the pack that it does not name. */
export function sheetRows(
  entries: readonly ShownSheet[],
  sheets: readonly MapSheet[],
): readonly SheetRow[] {
  const free = new Set(sheets);
  const take = (isMeant: (sheet: MapSheet) => boolean): MapSheet | null => {
    const found = [...free].find(isMeant) ?? null;
    if (found !== null) free.delete(found);
    return found;
  };
  // Those with the right number first, so that a second copy of a file does not take their place.
  const exact = entries.map(({ sheetId, sha256 }) =>
    take((sheet) => sheet.sheetId === sheetId && sheet.file.sha256 === sha256),
  );
  const found = entries.map(
    ({ sha256 }, i) => exact[i] ?? take((sheet) => sheet.file.sha256 === sha256),
  );

  const numbers = new Set(sheets.map(({ sheetId }) => sheetId));
  let last = 10_000;
  /** The number of a missing sheet: its own, unless this pack gave it to another one. */
  const numberOf = (own: string): string => {
    let number = own;
    while (numbers.has(number)) {
      last -= 1;
      number = `s${String(last).padStart(4, '0')}`;
    }
    numbers.add(number);
    return number;
  };
  return [
    ...entries.map((entry, i): SheetRow => {
      const sheet = found[i] ?? null;
      const { sheetId, name } = sheet ?? { sheetId: numberOf(entry.sheetId), name: entry.name };
      return { shown: { ...entry, sheetId, name }, sheet };
    }),
    ...[...free].map((sheet): SheetRow => ({ shown: newEntry(sheet, false), sheet })),
  ];
}

/** The rows that the map shows, the topmost first. */
export const rowsOnMap = (isShown: boolean, rows: readonly SheetRow[]): readonly SheetRow[] =>
  isShown ? rows.filter(({ sheet, shown }) => sheet !== null && shown.isShown) : [];

/** What `rows` say as their source or their marking; each once. */
export const wordsOf = (
  rows: readonly SheetRow[],
  word: 'source' | 'marking',
): readonly string[] => [
  ...new Set(rows.map(({ sheet }) => sheet?.[word].trim() ?? '').filter((each) => each !== '')),
];
