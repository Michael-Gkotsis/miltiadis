import { err, ok, type ItemId, type PackDetail } from '@miltiadis/domain';
import {
  aPackManifest,
  createMemoryPackCatalogue,
  createMemorySettings,
} from '@miltiadis/domain/testing';
import { expect, test, vi } from 'vitest';
import { createPackStore } from '@/entities/terrain-pack/index.ts';
import type { IpcError, Library, Packs } from '@/shared/api/index.ts';
import { createOpenPack } from './open-pack.ts';

/** One content hash for each digit: the mount id is its first 16 characters. */
const hashOf = (digit: number): string => String(digit).repeat(64);

/** A row of the catalogue; packs of one `digit` are copies of one pack. */
const aRow = (item: number, digit = item, change: Partial<PackDetail> = {}): PackDetail => {
  const { sources, extentE7 } = aPackManifest();
  return {
    item,
    uid: `pack-${String(digit)}`,
    name: `Pack ${String(item).padStart(3, '0')}`,
    contentHash: hashOf(digit),
    utmZone: 34,
    finestCellMm: 2000,
    verticalDatum: 'EGM2008',
    licence: 'CC0-1.0',
    bytes: 5_000_000,
    extent: extentE7,
    isOverview: false,
    status: 'ok',
    modifiedAtMs: item,
    layers: [],
    sources,
    ...change,
  };
};

const failure = (code: IpcError['code']) => err<IpcError>({ code, message: 'refused' });

/** Main as the model sees it: a catalogue of `rows`, and a record of what was asked. */
function aWorld(rows: readonly PackDetail[], recentItems: readonly ItemId[] = []) {
  const catalogue = createMemoryPackCatalogue(rows, (name) => name);
  const asked: { opened: ItemId[]; closed: string[] } = { opened: [], closed: [] };
  /** What main was asked to delete, and whether its pack was still on the map. */
  const deleted: { item: ItemId; wasShown: boolean }[] = [];
  /** What main refuses, and what the folder dialog ends in. */
  const answers = {
    refused: new Map<ItemId, IpcError['code']>(),
    folder: 'user.cancelled' as IpcError['code'] | ItemId,
    deletion: 'recycled' as 'recycled' | 'forgotten' | null,
  };
  const listeners = new Set<() => void>();
  const mount = (item: ItemId) => {
    const row = rows.find((found) => found.item === item);
    const contentHash = row?.contentHash ?? '';
    const manifest = aPackManifest({ id: row?.uid ?? '', name: row?.name ?? '', contentHash });
    return { mountId: contentHash.slice(0, 16), manifest, patches: [], sheets: [] };
  };
  let tell: Parameters<Packs['onUnpacking']>[0] = () => undefined;
  const packs: Packs = {
    ...catalogue,
    recent: () =>
      Promise.resolve(
        ok({ rows: recentItems.flatMap((item) => rows.filter((row) => row.item === item)) }),
      ),
    open: (item) => {
      asked.opened.push(item);
      const code = answers.refused.get(item);
      return Promise.resolve(code === undefined ? ok(mount(item)) : failure(code));
    },
    openBeside: () => Promise.resolve(failure('pack.missing')),
    openOverview: () => Promise.resolve(failure('pack.missing')),
    openFolder: () => {
      const { folder } = answers;
      return Promise.resolve(
        typeof folder === 'number' ? ok({ item: folder, ...mount(folder) }) : failure(folder),
      );
    },
    openZip: () => packs.openFolder(),
    openDropped: async () => {
      for (const doneBytes of [0, 50]) tell({ file: 'a.zip', doneBytes, totalBytes: 100 });
      await Promise.resolve();
      return packs.openFolder();
    },
    cancelUnpack: () => Promise.resolve(ok({})),
    onUnpacking: (listener) => {
      tell = listener;
      return () => undefined;
    },
    delete: (item) => {
      deleted.push({ item, wasShown: store.store.getState().pack?.item === item });
      const { deletion: outcome } = answers;
      return Promise.resolve(outcome === null ? failure('pack.not-deleted') : ok({ outcome }));
    },
    addHeights: () => Promise.resolve(failure('new-pack.failed')),
    removeHeights: () => Promise.resolve(ok({ patches: [], sheets: [] })),
    closeBeside: () => Promise.resolve(ok({})),
    close: (mountId) => {
      asked.closed.push(mountId);
      return Promise.resolve(ok({}));
    },
  };
  const library: Library = {
    listRoots: () =>
      Promise.resolve(
        ok({ roots: [{ id: 1, kind: 'library', label: 'maps/packs', status: 'ok' }] }),
      ),
    listProblems: () =>
      Promise.resolve(
        ok({
          rows: [
            { rootId: 1, relPath: '.', code: 'io' },
            { rootId: 1, relPath: 'old.tpack', code: 'parse' },
            { rootId: 1, relPath: 'later.tpack', code: 'newer_schema' },
          ],
          next: null,
        }),
      ),
    addRoot: () =>
      Promise.resolve(ok({ root: { id: 2, kind: 'library', label: 'usb/terrain', status: 'ok' } })),
    removeRoot: () => Promise.resolve(ok({})),
    rescan: () => Promise.resolve(ok({ scanned: 0, indexed: 0, problems: 0 })),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  const settings = createMemorySettings();
  const api = { packs, library, settings };
  const store = createPackStore();
  return {
    api,
    asked,
    deleted,
    answers,
    store,
    model: createOpenPack({ api, packs: store }),
    /** The catalogue says that it changed. */
    change: () => {
      listeners.forEach((listener) => {
        listener();
      });
    },
    lastPack: async () => {
      const read = await settings.get('library.lastPack');
      return read.ok ? read.value : read.error;
    },
  };
}

const lastOf = (digit: number) => ({ uid: `pack-${String(digit)}`, contentHash: hashOf(digit) });

test(
  'an opened pack replaces the open one and closes its mount; a refusal or a cancel leaves it open',
  { tags: ['exit:M01-X04'] },
  async () => {
    const { model, store, asked, answers, lastPack } = aWorld([aRow(1), aRow(2), aRow(3)]);
    const state = () => {
      const { status, pack, failure: why } = store.store.getState();
      return { status, item: pack?.item ?? null, why, dialog: model.store.getState().isOpen };
    };

    model.show();
    await model.open(1);
    expect(state()).toEqual({ status: 'open', item: 1, why: null, dialog: false });
    expect(Object.isFrozen(store.store.getState().pack?.manifest.frame)).toBe(true);
    expect(await lastPack()).toEqual(lastOf(1));

    answers.refused.set(2, 'pack.file-missing');
    model.show();
    await model.open(2);
    expect(state()).toEqual({ status: 'failed', item: 1, why: 'pack.file-missing', dialog: true });
    expect(await lastPack()).toEqual(lastOf(1));
    model.show();
    expect(state()).toEqual({ status: 'open', item: 1, why: null, dialog: true });
    await model.openFolder();
    expect(state()).toEqual({ status: 'open', item: 1, why: null, dialog: true });
    expect(asked.closed).toEqual([]);

    // A second request while one is under way is dropped.
    await Promise.all([model.open(3), model.open(1)]);
    expect(asked.opened).toEqual([1, 2, 3]);
    expect(state()).toEqual({ status: 'open', item: 3, why: null, dialog: false });
    expect(asked.closed).toEqual([hashOf(1).slice(0, 16)]);

    // A dropped zip shows the dialog and how far it is; after a cancel the open pack stands.
    const stop = model.connect();
    const dropped = model.openDropped(new File([], 'a.zip'));
    expect(model.store.getState()).toMatchObject({ isOpen: true, unpacking: { doneBytes: 50 } });
    await dropped;
    expect(model.store.getState().unpacking).toBe(null);
    expect(state()).toEqual({ status: 'open', item: 3, why: null, dialog: true });
    stop();

    // The folder of the open pack mounts under the same id, which must not then be closed.
    answers.folder = 3;
    await model.openFolder();
    expect(asked.closed).toEqual([hashOf(1).slice(0, 16)]);
    expect(await lastPack()).toEqual(lastOf(3));
  },
);

test(
  'at start the pack used last is opened again; without one, or when it cannot be, the dialog shows',
  { tags: ['exit:M01-X04'] },
  async () => {
    /** Item 3 is a copy of item 2 and was opened last; item 4 is not where it was. */
    const rows = [aRow(1), aRow(2), aRow(3, 2), aRow(4, 4, { status: 'missing' })];
    const cases = [
      { name: 'first start', last: null, refused: null, opened: [], note: null },
      { name: 'the copy opened last', last: lastOf(2), refused: null, opened: [3], note: null },
      { name: 'not in recent', last: lastOf(1), refused: null, opened: [1], note: null },
      {
        name: 'rebuilt',
        last: { uid: 'pack-1', contentHash: hashOf(9) },
        refused: null,
        opened: [],
        note: { kind: 'last-pack-missing' },
      },
      {
        name: 'gone',
        last: lastOf(4),
        refused: null,
        opened: [],
        note: { kind: 'last-pack-missing' },
      },
      { name: 'refused', last: lastOf(1), refused: 'pack.invalid', opened: [1], note: null },
    ] as const;

    for (const { name, last, refused, opened, note } of cases) {
      const { api, model, store, asked, answers } = aWorld(rows, [3]);
      await api.settings.set('library.lastPack', last);
      if (refused !== null) answers.refused.set(1, refused);
      await model.restore();
      await model.restore();
      const open = refused === null && opened.length > 0;
      expect.soft(asked.opened, name).toEqual(opened);
      expect.soft(model.store.getState().isOpen, name).toBe(!open);
      expect.soft(model.store.getState().note, name).toEqual(note);
      expect.soft(store.store.getState().status === 'open', name).toBe(open);
      expect.soft(store.store.getState().failure, name).toBe(refused);
    }

    // What the person chose while the start was still looking stands.
    const { api, model, asked } = aWorld(rows);
    await api.settings.set('library.lastPack', lastOf(1));
    const restored = model.restore();
    await model.open(2);
    await restored;
    expect(asked.opened).toEqual([2]);
  },
);

test(
  'the dialog lists every pack and every problem, and reads again when the catalogue changes',
  { tags: ['exit:M01-X04'] },
  async () => {
    // One more than a page of `packs:list` holds.
    const rows = Array.from({ length: 201 }, (_, i) => aRow(i + 1, 1));
    const { model, change } = aWorld(rows, [7]);
    const stop = model.connect();
    const library = () => model.store.getState().library;

    model.show();
    await vi.waitFor(() => {
      expect(library().kind).toBe('ready');
    });
    const first = library();
    expect(first).toMatchObject({
      recent: [{ item: 7 }],
      // Places are the label of the folder and the name in it, never a path; a pack of a later
      // version is a card, not a problem.
      problems: [
        { place: 'maps/packs', code: 'io' },
        { place: 'maps/packs/old.tpack', code: 'parse' },
      ],
    });
    expect(first.kind === 'ready' && first.packs.length).toBe(201);

    change();
    await vi.waitFor(() => {
      expect(library()).not.toBe(first);
    });
    model.hide();
    const hidden = library();
    change();
    await model.addFolder();
    expect(model.store.getState().note).toEqual({ kind: 'folder-added', folder: 'usb/terrain' });
    expect(library()).toBe(hidden);
    stop();
  },
);

test(
  'a failed read of the pack stands until the pack opens again or is dismissed; a refused reopening says why',
  { tags: ['exit:M01-X04'] },
  async () => {
    const { model, store, asked, answers } = aWorld([aRow(1), aRow(2)]);
    const state = () => {
      const { pack, failure: why, isUnreadable } = store.store.getState();
      return { item: pack?.item ?? null, isUnreadable, why, dialog: model.store.getState().isOpen };
    };
    const fail = () => {
      store.send({ kind: 'read-failed' });
    };

    await model.open(1);
    fail();
    expect(state()).toEqual({ item: 1, isUnreadable: true, why: null, dialog: false });

    // Its drive is still away: the message stays, and the dialog says why.
    answers.refused.set(1, 'pack.file-missing');
    await model.reopen();
    expect(state()).toEqual({
      item: 1,
      isUnreadable: true,
      why: 'pack.file-missing',
      dialog: true,
    });

    // Back: the same item opens, its mount is not closed, and the message goes.
    answers.refused.clear();
    model.hide();
    await model.reopen();
    expect(state()).toEqual({ item: 1, isUnreadable: false, why: null, dialog: false });
    expect(asked).toEqual({ opened: [1, 1, 1], closed: [] });

    fail();
    store.send({ kind: 'read-failure-dismissed' });
    expect(state().isUnreadable).toBe(false);
    fail();
    await model.open(2);
    expect(state()).toEqual({ item: 2, isUnreadable: false, why: null, dialog: false });
  },
);

test(
  'a pack is deleted only after a yes, the open one leaves the map first, and the next start does not miss it',
  { tags: ['exit:M01-X04'] },
  async () => {
    const rows = [aRow(1), aRow(2), aRow(3)] as const;
    const { model, store, asked, deleted, answers, lastPack } = aWorld(rows);
    const note = () => model.store.getState().note;
    await model.open(1);

    await model.deletePack();
    model.askDelete(rows[1]);
    model.keepPack();
    await model.deletePack();
    expect(deleted).toEqual([]);

    // Another pack than the open one: the map and the last pack stay.
    model.askDelete(rows[1]);
    await Promise.all([model.deletePack(), model.deletePack()]);
    expect(deleted).toEqual([{ item: 2, wasShown: false }]);
    expect(note()).toEqual({ kind: 'deleted', name: 'Pack 002' });
    expect(store.store.getState().pack?.item).toBe(1);
    expect(await lastPack()).toEqual(lastOf(1));

    // Refused: the pack is closed, and its files and the last pack stay.
    answers.deletion = null;
    model.askDelete(rows[0]);
    await model.deletePack();
    expect(deleted.at(-1)).toEqual({ item: 1, wasShown: false });
    expect(asked.closed).toEqual([hashOf(1).slice(0, 16)]);
    expect(store.store.getState()).toMatchObject({ status: 'none', pack: null });
    expect(note()).toEqual({ kind: 'delete-failed', name: 'Pack 001' });
    expect(await lastPack()).toEqual(lastOf(1));

    answers.deletion = 'forgotten';
    model.askDelete(rows[0]);
    await model.deletePack();
    expect(note()).toEqual({ kind: 'forgotten', name: 'Pack 001' });
    expect(await lastPack()).toBe(null);
  },
);
