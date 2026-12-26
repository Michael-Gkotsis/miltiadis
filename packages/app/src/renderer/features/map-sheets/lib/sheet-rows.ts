/**
 * The map sheets of a project held against those that lie beside the packs on the map (M15-T12, M16).
 *
 * @remarks
 * Owns: `sheetRows`: which sheet of the packs each entry of the project means, and which are missing; and
 * which of them the map shows, with their sources and markings.
 * Does not own: the entries (`../model/sheets-part.ts`) or the sheets (`entities/terrain-pack`).
 * Runs in: Electron renderer, without the DOM.
 *
 * A pack numbers its sheets itself. On another computer the same file can therefore have another number,
 * and the number of the project can be that of another sheet: the SHA-256 of the file says what is meant.
 *
 * A sheet beside another pack than the open one is listed only when the project names it: those packs come and
 * go with the view.
 */
import type { MapSheet, ShownSheet } from '@miltiadis/domain';
import type { BesidePack } from '@/entities/terrain-pack/index.ts';

/** A line of the list. */
export interface SheetRow {
  /**
   * How the project shows it. Its number stands for the row: it is that of the sheet if that lies beside the open
   * pack.
   */
  readonly shown: ShownSheet;
  /** Null for one that lies beside no pack on the map. */
  readonly sheet: MapSheet | null;
  /** The other pack that it lies beside; null for the open one. */
  readonly beside: BesidePack | null;
}

/** How a sheet is listed that the project says nothing of. */
export const newEntry = (sheet: MapSheet, isShown: boolean): ShownSheet => ({
  sheetId: sheet.sheetId,
  sha256: sheet.file.sha256,
  name: sheet.name,
  isShown,
  strengthPct: 100,
  // Through a drawing whose white is clear the map is meant to be seen.
  hidesMap: !sheet.isWhiteClear,
});

/**
 * The entries of the project, topmost first, and after them the `sheets` of the open pack that it does not name.
 */
export function sheetRows(
  entries: readonly ShownSheet[],
  sheets: readonly MapSheet[],
  others: readonly BesidePack[] = [],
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
  /** The number of any other sheet: its own, unless the open pack gave it to another one. */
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
      const own = found[i] ?? null;
      if (own !== null) {
        const { sheetId, name } = own;
        return { shown: { ...entry, sheetId, name }, sheet: own, beside: null };
      }
      const isMeant = ({ file }: MapSheet): boolean => file.sha256 === entry.sha256;
      const beside = others.find((pack) => pack.sheets.some(isMeant)) ?? null;
      const sheet = beside?.sheets.find(isMeant) ?? null;
      const name = sheet?.name ?? entry.name;
      return { shown: { ...entry, sheetId: numberOf(entry.sheetId), name }, sheet, beside };
    }),
    ...[...free].map((sheet): SheetRow => ({ shown: newEntry(sheet, false), sheet, beside: null })),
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
