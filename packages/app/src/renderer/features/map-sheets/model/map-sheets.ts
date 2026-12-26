/**
 * The map sheets of the window: the list of the panel, what is done with it, and showing them on the map
 * (M15-T08, M15-T12).
 *
 * @remarks
 * Owns: `createMapSheets`: the rows, their changes as steps of the project's undo, the record of a sheet
 * and its removal, following the map, and whose sheets an output shows.
 * Does not own: which sheet an entry means (`../lib/sheet-rows.ts`), making a sheet (`placing.ts`), the list
 * on screen (`../ui`) or the drawing (`shared/map-adapter`).
 * Runs in: Electron renderer.
 *
 * A sheet lies beside its pack, so that every project on that pack can show it. With several packs on the map
 * the sheets of each are shown that the project names. Showing, order and strength
 * belong to the project and can be undone. The name, the source, the marking and the removal belong to the
 * sheet and cannot.
 */
import type { MapSheet, ShownSheet } from '@miltiadis/domain';
import { createStore, type StoreApi } from 'zustand/vanilla';
import type { ProjectDocument } from '@/entities/map-project/index.ts';
import type { PackStore } from '@/entities/terrain-pack/index.ts';
import type { Sheets } from '@/shared/api/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { sheetLayer } from '../lib/sheet-layer.ts';
import { newEntry, rowsOnMap, sheetRows, wordsOf, type SheetRow } from '../lib/sheet-rows.ts';
import { SHEETS_PART } from './sheets-part.ts';

export interface SheetsState {
  /** Whether the map shows sheets at all. */
  readonly isShown: boolean;
  /** The topmost first. */
  readonly rows: readonly SheetRow[];
  /** A change of a sheet or its removal did not work. */
  readonly hasFailed: boolean;
}

/** What a planner says of a sheet. */
export type SheetWords = Pick<MapSheet, 'name' | 'source' | 'marking'>;

export interface MapSheets {
  readonly store: StoreApi<SheetsState>;
  readonly showAll: (isShown: boolean) => void;
  readonly change: (
    sheetId: string,
    change: Partial<Pick<ShownSheet, 'isShown' | 'strengthPct' | 'hidesMap'>>,
  ) => void;
  /** Puts a sheet at the place `to` of the list, counted from the top. */
  readonly move: (sheetId: string, to: number) => void;
  /** Writes other words into the record of a sheet; whether it worked. */
  readonly describe: (sheetId: string, words: SheetWords) => Promise<boolean>;
  /** Deletes the sheet beside the pack, or takes a missing one off the list. */
  readonly remove: (sheetId: string) => Promise<void>;
  /** Takes the sheets that a build gave, and shows the one that was made, on top of the others if it is new. */
  readonly take: (mountId: string, sheets: readonly MapSheet[], built: string) => void;
  /** Keeps a sheet off the map while it is being placed anew; null for none. */
  readonly holdBack: (sheetId: string | null) => void;
  readonly forgetFailure: () => void;
  /** Shows the sheets on `map` from now on. */
  readonly follow: (map: Pick<MapAdapter, 'setSheets'>) => void;
  /** Whose they are, for the credits of an output; each once. */
  readonly sources: () => readonly string[];
  /** The markings that an output of the map carries because of them; each once. */
  readonly markings: () => readonly string[];
  /** Whether there is a sheet on the map, which a video could fade. */
  readonly isAnyShown: () => boolean;
}

export interface MapSheetsDeps {
  readonly document: ProjectDocument;
  readonly packs: PackStore;
  readonly api: Pick<Sheets, 'change' | 'remove'>;
}

export function createMapSheets({ document, packs, api }: MapSheetsDeps): MapSheets {
  const present = () => {
    const { sheets, beside } = packs.store.getState();
    return { part: document.get(SHEETS_PART), sheets, beside };
  };
  let from = present();
  const rowsNow = () => sheetRows(from.part.sheets, from.sheets, from.beside);
  const store = createStore<SheetsState>()(() => ({
    isShown: from.part.isShown,
    rows: rowsNow(),
    hasFailed: false,
  }));
  let map: Pick<MapAdapter, 'setSheets'> | null = null;
  let heldBack: string | null = null;

  const shownRows = (): readonly SheetRow[] => {
    const { isShown, rows } = store.getState();
    return rowsOnMap(isShown, rows);
  };
  const draw = (): void => {
    const { pack } = packs.store.getState();
    if (map === null || pack === null) return;
    const layers = shownRows()
      .filter(({ shown }) => shown.sheetId !== heldBack)
      .flatMap((row) => sheetLayer(row, pack) ?? []);
    map.setSheets(layers.toReversed());
  };
  const follow = (): void => {
    const now = present();
    if (now.part === from.part && now.sheets === from.sheets && now.beside === from.beside) return;
    from = now;
    store.setState({ isShown: now.part.isShown, rows: rowsNow() });
    draw();
  };
  document.store.subscribe(follow);
  packs.store.subscribe(follow);

  /** Changes the list as one step; every row is then an entry of the project. */
  const alter = (
    recipe: (entries: readonly ShownSheet[]) => readonly ShownSheet[],
    gesture?: string,
  ): void => {
    document.change(
      SHEETS_PART,
      (state) => {
        const before = store.getState().rows.map(({ shown }) => shown);
        const sheets = recipe(before);
        return sheets === before ? state : { ...state, sheets };
      },
      gesture,
    );
  };
  /** Where the sheet of a row lies, and its number there; null for a missing one. */
  const placeOf = (rowId: string): { mountId: string; sheetId: string } | null => {
    const row = store.getState().rows.find(({ shown }) => shown.sheetId === rowId);
    const mountId = (row?.beside ?? packs.store.getState().pack)?.mountId;
    if (row?.sheet == null || mountId === undefined) return null;
    return { mountId, sheetId: row.sheet.sheetId };
  };

  return {
    store,
    showAll(isShown) {
      document.change(SHEETS_PART, (state) => ({ ...state, isShown }));
    },
    change(sheetId, change) {
      const isSlider = change.strengthPct !== undefined;
      alter(
        (entries) =>
          entries.map((each) => (each.sheetId === sheetId ? { ...each, ...change } : each)),
        isSlider ? `sheet-strength-${sheetId}` : undefined,
      );
    },
    move(sheetId, to) {
      alter((entries) => {
        const moved = entries.find((each) => each.sheetId === sheetId);
        if (moved === undefined || entries[to] === undefined || entries[to] === moved) {
          return entries;
        }
        const others = entries.filter((each) => each !== moved);
        return [...others.slice(0, to), moved, ...others.slice(to)];
      });
    },
    async describe(sheetId, words) {
      const place = placeOf(sheetId);
      // The rows stand in the order of the entries, whose number can be another one.
      const at = store.getState().rows.findIndex(({ shown }) => shown.sheetId === sheetId);
      if (place === null) return false;
      const reply = await api.change({ ...place, ...words });
      if (!reply.ok) return false;
      packs.send({ kind: 'sheets-changed', mountId: place.mountId, sheets: reply.value.sheets });
      // The name in the project says which sheet is missing, where it is.
      document.note(SHEETS_PART, (state) => ({
        ...state,
        sheets: state.sheets.map((each, i) => (i === at ? { ...each, name: words.name } : each)),
      }));
      return true;
    },
    async remove(sheetId) {
      const place = placeOf(sheetId);
      const at = store.getState().rows.findIndex(({ shown }) => shown.sheetId === sheetId);
      const entry = document.get(SHEETS_PART).sheets[at];
      if (place !== null) {
        // Off the map first: Windows deletes no file that is being read.
        heldBack = sheetId;
        draw();
        const reply = await api.remove(place.mountId, place.sheetId);
        heldBack = null;
        if (!reply.ok) {
          store.setState({ hasFailed: true });
          draw();
          return;
        }
        packs.send({ kind: 'sheets-changed', mountId: place.mountId, sheets: reply.value.sheets });
      }
      if (entry === undefined) return;
      // By its file, since another project can have come meanwhile.
      alter((entries) =>
        entries[at]?.sha256 === entry.sha256 ? entries.filter((_, i) => i !== at) : entries,
      );
    },
    take(mountId, sheets, built) {
      // A sheet beside another pack can have the same number.
      const isAnew = store
        .getState()
        .rows.some(
          ({ shown, sheet, beside }) =>
            shown.sheetId === built && sheet !== null && beside === null,
        );
      packs.send({ kind: 'sheets-changed', mountId, sheets });
      const sheet = sheets.find((each) => each.sheetId === built);
      if (sheet === undefined || packs.store.getState().pack?.mountId !== mountId) return;
      document.change(SHEETS_PART, () => {
        const entries = store.getState().rows.map(({ shown }) => shown);
        const others = entries.filter((each) => each.sheetId !== built);
        return {
          isShown: true,
          sheets: isAnew
            ? entries.map((each) => (each.sheetId === built ? { ...each, isShown: true } : each))
            : [newEntry(sheet, true), ...others],
        };
      });
    },
    holdBack(sheetId) {
      if (heldBack === sheetId) return;
      heldBack = sheetId;
      draw();
    },
    forgetFailure() {
      store.setState({ hasFailed: false });
    },
    follow(next) {
      map = next;
      draw();
    },
    sources: () => wordsOf(shownRows(), 'source'),
    markings: () => wordsOf(shownRows(), 'marking'),
    isAnyShown: () => shownRows().length > 0,
  };
}
