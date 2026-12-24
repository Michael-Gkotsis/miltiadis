import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DiagnosticData, type LogDiagnostic } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { createPackMounts } from '../../packs/mounts.ts';
import { anArchive, packShelf } from '../../packs/pack-folder.testing.ts';
import { NOW_MS, openLibrary } from '../../storage/library.testing.ts';
import type { CatalogueCall } from '../../storage/operations.ts';
import { temporaryCatalogue } from '../../storage/temp-folder.ts';
import { createRegisterChannel } from '../register.ts';
import type { SenderEvent } from '../sender.ts';
import { registerLibraryHandlers } from './library.ts';
import { registerPackHandlers } from './packs.ts';

interface Reply {
  readonly ok: boolean;
  readonly value?: unknown;
  readonly error?: { readonly code: string };
}

/** The library and pack channels over one database, answers held to the contract. */
function harness(folder: string) {
  const listeners = new Map<string, (event: SenderEvent, request: unknown) => Promise<unknown>>();
  const register = createRegisterChannel({
    ipcMain: { handle: (channel, listener) => void listeners.set(channel, listener) },
    isAllowedSender: () => true,
    report: () => undefined,
    validateResponses: true,
  });
  const library = openLibrary(folder);
  const mounts = createPackMounts();
  /** What the next folder dialogs answer; `null` when the person closes one. */
  const dialog: (string | null)[] = [];
  const chooseFolder = () => Promise.resolve(dialog.shift() ?? null);
  /** Set to make the database refuse to add a pack. */
  const database = { refuses: false };
  const catalogue: CatalogueCall = (op, args) =>
    database.refuses && op === 'library.addPack'
      ? Promise.reject(new Error('storage.full'))
      : library.call(op, args);
  const logged: string[] = [];
  const log: LogDiagnostic = (_level, _source, event, data) => {
    expect.soft(DiagnosticData[event].safeParse(data).success, event).toBe(true);
    logged.push(event);
  };
  const now = () => NOW_MS;
  registerLibraryHandlers(register, { catalogue, chooseFolder, now });
  registerPackHandlers(register, { catalogue, mounts, chooseFolder, now, log });
  const replies: unknown[] = [];
  const call = async (channel: string, request: unknown = {}): Promise<Reply> => {
    const reply = await listeners.get(channel)?.({ sender: null, senderFrame: null }, request);
    replies.push(reply);
    return reply as Reply;
  };
  return { library, mounts, dialog, database, logged, replies, call };
}

// slow: it writes pack folders and a database file.
test(
  'the library and pack channels add folders by the dialog only, open and remember packs and give no path away',
  { tags: ['security', 'slow'] },
  async () => {
    const shelf = packShelf();
    const catalogue = temporaryCatalogue();
    try {
      const named = (name: string, hash: string) =>
        shelf.pack(name, {
          contentHash: hash.repeat(64),
          manifest: { id: name.replace('/', '-'), name },
        });
      named('maps/good', 'a');
      const flipped = named('maps/flipped', 'b');
      writeFileSync(join(flipped.folder, 'elevation.pmtiles'), anArchive(3));
      const outside = named('outside', 'c');
      const refused = named('refused', 'd');
      const main = harness(catalogue.folder);
      const { call, dialog, mounts, library } = main;
      const value = async (channel: string, request?: unknown) =>
        (await call(channel, request)).value;
      const code = async (channel: string, request?: unknown) =>
        (await call(channel, request)).error?.code;
      const rows = async (channel: string, request: unknown) =>
        ((await value(channel, request)) as { rows: { item: number; name: string }[] }).rows;
      const listed = () => rows('packs:list', { sort: 'name', limit: 200 });
      const recent = async () => (await rows('packs:recent', { limit: 10 })).map((r) => r.name);

      expect(await code('library:addRoot')).toBe('user.cancelled');
      expect(await value('library:listRoots')).toEqual({ roots: [] });
      dialog.push(join(shelf.root, 'maps'));
      expect(await value('library:addRoot')).toMatchObject({
        root: { id: 1, kind: 'library', status: 'ok' },
      });
      await library.idle();
      const [damaged, good] = await listed();
      if (damaged === undefined || good === undefined) throw new Error('two packs');
      expect([damaged.name, good.name]).toEqual(['maps/flipped', 'maps/good']);

      expect(await value('packs:get', { item: good.item })).toMatchObject({ name: 'maps/good' });
      expect(await code('packs:get', { item: 99 })).toBe('pack.missing');
      expect(await code('packs:open', { item: 99 })).toBe('pack.missing');
      // Its archives have the right sizes and headers: only the library knows it is damaged.
      expect(await code('packs:open', { item: damaged.item })).toBe('pack.invalid');
      expect(await value('packs:open', { item: good.item })).toMatchObject({
        mountId: 'a'.repeat(16),
      });
      expect(await recent()).toEqual(['maps/good']);

      expect(await code('packs:openFolder')).toBe('user.cancelled');
      // A folder that is no pack is not added to the library.
      dialog.push(shelf.root);
      expect(await code('packs:openFolder')).toBe('pack.missing');
      // A database that refuses leaves nothing mounted.
      main.database.refuses = true;
      dialog.push(refused.folder);
      expect(await code('packs:openFolder')).toBe('ipc.handler-failed');
      expect(mounts.find('d'.repeat(16))).toBeUndefined();
      main.database.refuses = false;
      expect(await value('library:listRoots')).toMatchObject({ roots: [{ id: 1 }] });

      dialog.push(outside.folder);
      expect(await value('packs:openFolder')).toMatchObject({ mountId: 'c'.repeat(16) });
      expect(await value('library:listRoots')).toMatchObject({
        roots: [{ id: 1 }, { kind: 'external' }],
      });
      expect((await recent()).toSorted()).toEqual(['maps/good', 'outside']);
      // A pack of a library folder chosen in the dialog stays where it is.
      dialog.push(join(shelf.root, 'maps', 'good.tpack'));
      expect(await value('packs:openFolder')).toMatchObject({ item: good.item });

      expect(await value('library:rescan')).toMatchObject({ scanned: 3, problems: 1 });
      await library.idle();
      expect(await value('library:listProblems', { limit: 1 })).toEqual({
        rows: [{ rootId: 1, relPath: 'flipped.tpack', code: 'hash_mismatch' }],
        next: null,
      });

      expect(await value('library:removeRoot', { rootId: 1 })).toEqual({});
      expect((await listed()).map((row) => row.name)).toEqual(['outside']);
      expect(await recent()).toEqual(['outside']);

      expect(main.logged).toContain('pack.opened');
      expect(main.logged).toContain('pack.open-failed');
      expect(JSON.stringify(main.replies)).not.toContain(shelf.root);
      await mounts.closeAll();
      library.close();
    } finally {
      shelf.remove();
      catalogue.remove();
    }
  },
);
