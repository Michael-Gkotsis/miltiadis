import { parseProjectSheets, type MapSheet, type PackManifest } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { createProjectDocument } from '@/entities/map-project/index.ts';
import { createPackStore } from '@/entities/terrain-pack/index.ts';
import type { Sheets } from '@/shared/api/index.ts';
import type { MapSheetLayer } from '@/shared/map-adapter/index.ts';
import { createMapSheets } from './map-sheets.ts';
import { SHEETS_PART } from './sheets-part.ts';

/** A sheet beside a pack, made from the file whose SHA-256 is `letter` 64 times. */
const sheetOf = (sheetId: string, letter: string, words: Partial<MapSheet> = {}): MapSheet =>
  // SAFETY: the list of sheets asks for no more than stands here.
  ({
    sheetId,
    name: `Sheet ${letter}`,
    source: '',
    marking: '',
    isWhiteClear: false,
    file: { sha256: letter.repeat(64) },
    placed: { by: 'file', crs: 'WGS 84' },
    margin: null,
    picture: {
      sha256: letter.repeat(64),
      minZoom: 10,
      maxZoom: 16,
      extentE7: { minLonE7: 0, minLatE7: 0, maxLonE7: 1e7, maxLatE7: 1e7 },
    },
    ...words,
  }) as unknown as MapSheet;

/** A project over an open pack with `sheets`; `drawn` is what its map shows, the lowest first. */
function projectOver(sheets: readonly MapSheet[]) {
  const document = createProjectDocument();
  const packs = createPackStore();
  const manifest = { frame: { hemisphere: 'N' } } as PackManifest;
  packs.send({ kind: 'opened', pack: { item: 0, mountId: '0a', manifest }, patches: [], sheets });
  let beside = sheets;
  const reply = (next: readonly MapSheet[]) => {
    beside = next;
    return Promise.resolve({ ok: true, value: { sheets: next } });
  };
  const api = {
    change: ({ sheetId, name }: { sheetId: string; name: string }) =>
      reply(beside.map((each) => (each.sheetId === sheetId ? { ...each, name } : each))),
    remove: (_: string, sheetId: string) => reply(beside.filter((it) => it.sheetId !== sheetId)),
  } as unknown as Sheets;
  const list = createMapSheets({ document, packs, api });
  let drawn: readonly MapSheetLayer[] = [];
  list.follow({
    setSheets(next) {
      drawn = next;
    },
  });
  const rows = () =>
    list.store.getState().rows.map(({ shown, sheet }) => [shown.name, sheet?.sheetId ?? 'missing']);
  return {
    document,
    packs,
    list,
    rows,
    drawn: () => drawn.map(({ key }) => key.slice(0, 5)),
    mounts: () => drawn.map(({ mountId }) => mountId),
  };
}

test(
  'a project brings its sheets back over a pack that numbers them otherwise, and names the missing ones',
  { tags: ['format'] },
  async () => {
    const [a, b] = [sheetOf('s0001', 'a', { marking: 'EXERCISE' }), sheetOf('s0002', 'b')];
    const first = projectOver([a, b]);
    // A sheet that the project does not name is listed, but not shown.
    expect.soft(first.drawn()).toEqual([]);
    first.list.take('0a', [a, b], 's0002');
    first.list.take('0a', [a, b], 's0001');
    first.list.change('s0001', { strengthPct: 40 });
    expect.soft(first.drawn()).toEqual(['s0002', 's0001']);
    expect.soft(first.list.markings()).toEqual(['EXERCISE']);
    first.document.undo();
    expect.soft(first.list.store.getState().rows[0]?.shown.strengthPct).toBe(100);
    first.document.redo();

    const entry = SHEETS_PART.write(first.document.get(SHEETS_PART));
    const saved = entry === null ? null : parseProjectSheets(entry.data);
    if (!saved?.ok) throw new Error('the entry cannot be read');
    // There file A has the number of file B here, and B is missing.
    const other = projectOver([sheetOf('s0002', 'a'), sheetOf('s0001', 'c')]);
    other.document.note(SHEETS_PART, () => saved.value);
    expect.soft(other.rows()).toEqual([
      ['Sheet a', 's0002'],
      ['Sheet b', 'missing'],
      ['Sheet c', 's0001'],
    ]);
    expect.soft(other.drawn()).toEqual(['s0002']);

    // A new name and a removal mean the sheet of the row, not the one that had its number.
    const words = { name: 'Bridge', source: '', marking: '' };
    expect.soft(await other.list.describe('s0002', words)).toBe(true);
    const names = () => other.document.get(SHEETS_PART).sheets.map(({ name }) => name);
    expect.soft(names()).toEqual(['Bridge', 'Sheet b']);
    await other.list.remove('s0002');
    expect.soft(other.rows()).toEqual([
      ['Sheet b', 'missing'],
      ['Sheet c', 's0001'],
    ]);

    // B lies beside a neighbour, under the number that C has here. What else lies there is not listed.
    const manifest = { frame: { hemisphere: 'N' } } as PackManifest;
    const neighbour = { item: 1, mountId: '0b', manifest };
    const sheets = [sheetOf('s0001', 'b'), sheetOf('s0002', 'd')];
    other.packs.send({ kind: 'beside', packs: [{ ...neighbour, sheets }] });
    expect.soft(other.rows()).toEqual([
      ['Sheet b', 's0001'],
      ['Sheet c', 's0001'],
    ]);
    other.list.change(other.list.store.getState().rows[0]?.shown.sheetId ?? '', { isShown: true });
    expect.soft(other.drawn()).toEqual(['s0001']);
    expect.soft(other.mounts()).toEqual(['0b']);

    // The first sheet of the open pack has the number of B in the list, and is new all the same.
    const third = projectOver([]);
    third.document.change(SHEETS_PART, (state) => ({
      ...state,
      sheets: other.list.store
        .getState()
        .rows.slice(0, 1)
        .map(({ shown }) => ({ ...shown, sheetId: 's0001' })),
    }));
    third.packs.send({ kind: 'beside', packs: [{ ...neighbour, sheets }] });
    third.list.take('0a', [sheetOf('s0001', 'e')], 's0001');
    expect.soft(third.rows().map(([name]) => name)).toEqual(['Sheet e', 'Sheet b']);
  },
);
