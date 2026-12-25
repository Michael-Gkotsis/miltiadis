import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DiagnosticData, type LogDiagnostic } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import type { UnpackProgress } from '../../../ipc-contract/packs.ts';
import { createPackMounts } from '../../packs/mounts.ts';
import { anArchive, packShelf } from '../../packs/pack-folder.testing.ts';
import { zipOf } from '../../packs/zip.testing.ts';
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
function harness(folder: string, packsFolder = '') {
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
  /** The system's recycle bin: what went there, and whether it takes anything. */
  const bin = { refuses: false, folders: [] as string[] };
  const logged: string[] = [];
  const log: LogDiagnostic = (_level, _source, event, data) => {
    expect.soft(DiagnosticData[event].safeParse(data).success, event).toBe(true);
    logged.push(event);
  };
  const now = () => NOW_MS;
  registerLibraryHandlers(register, { catalogue, chooseFolder, now });
  const told: UnpackProgress[] = [];
  registerPackHandlers(register, {
    catalogue,
    mounts,
    chooseFolder,
    now,
    log,
    chooseZip: chooseFolder,
    packsFolder,
    patchesFolder: '',
    unpacking: (progress) => void told.push(progress),
    trash: (folder) => {
      if (bin.refuses) return Promise.reject(new Error('no recycle bin'));
      bin.folders.push(folder);
      rmSync(folder, { recursive: true });
      return Promise.resolve();
    },
  });
  const replies: unknown[] = [];
  const call = async (channel: string, request: unknown = {}): Promise<Reply> => {
    const reply = await listeners.get(channel)?.({ sender: null, senderFrame: null }, request);
    replies.push(reply);
    return reply as Reply;
  };
  return { library, mounts, dialog, database, bin, logged, replies, told, call };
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
      expect(await code('packs:open', { item: 99, isBeside: false })).toBe('pack.missing');
      // Its archives have the right sizes and headers: only the library knows it is damaged.
      expect(await code('packs:open', { item: damaged.item, isBeside: false })).toBe(
        'pack.invalid',
      );
      expect(await value('packs:open', { item: good.item, isBeside: false })).toMatchObject({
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

// slow: it writes pack folders, zips and a database file.
test(
  'a chosen or dropped zip is unpacked once into the library, one that the library holds is not, and no answer gives a path away',
  { tags: ['security', 'slow'] },
  async () => {
    const shelf = packShelf();
    const catalogue = temporaryCatalogue();
    try {
      const packsFolder = join(shelf.root, 'own');
      const main = harness(catalogue.folder, packsFolder);
      const { call, dialog, library, mounts, told } = main;
      const zipped = (name: string, hash: string) => {
        const pack = shelf.pack(name, {
          contentHash: hash.repeat(64),
          manifest: { id: name, name },
        });
        const files = ['manifest.json', 'basemap.pmtiles', 'elevation.pmtiles'];
        const data = (file: string) => readFileSync(join(pack.folder, file));
        const zip = join(shelf.root, `${name}.zip`);
        zipOf(
          zip,
          files.map((file) => ({ name: file, data: data(file) })),
        );
        return { zip, folder: pack.folder };
      };
      const ridge = zipped('ridge', 'a');
      const ford = zipped('ford', 'b');

      expect(await call('packs:openZip')).toMatchObject({ error: { code: 'user.cancelled' } });
      dialog.push(ridge.zip);
      const first = await call('packs:openZip');
      expect(first).toMatchObject({ ok: true, value: { mountId: 'a'.repeat(16) } });
      expect(told.at(0)).toMatchObject({ file: 'ridge.zip', doneBytes: 0 });
      expect(readdirSync(packsFolder)).toEqual([`ridge-${'a'.repeat(16)}.tpack`]);
      await library.idle();

      // The library has it: the same item opens, and nothing is unpacked.
      told.length = 0;
      expect(await call('packs:openDropped', { path: ridge.zip })).toEqual(first);
      expect(told).toEqual([]);
      dialog.push(ford.folder);
      expect(await call('packs:openFolder')).toMatchObject({ ok: true });
      expect(await call('packs:openDropped', { path: ford.zip })).toMatchObject({ ok: true });
      expect(readdirSync(packsFolder)).toHaveLength(1);

      // A folder is dropped like a zip; what is neither gives its reason.
      expect(await call('packs:openDropped', { path: ford.folder })).toMatchObject({ ok: true });
      const gone = await call('packs:openDropped', { path: join(shelf.root, 'gone.zip') });
      expect(gone).toMatchObject({ error: { code: 'pack.missing' } });
      const text = join(ford.folder, 'manifest.json');
      const noZip = await call('packs:openDropped', { path: text });
      expect(noZip).toMatchObject({ error: { code: 'zip.damaged' } });

      // A cancel leaves nothing, and the next one is unpacked again.
      const dale = zipped('dale', 'c');
      const waiting = call('packs:openDropped', { path: dale.zip });
      while (told.length === 0) await new Promise((resolve) => setImmediate(resolve));
      expect(await call('packs:cancelUnpack')).toMatchObject({ ok: true });
      expect(await waiting).toMatchObject({ error: { code: 'user.cancelled' } });
      expect(readdirSync(packsFolder)).toHaveLength(1);
      expect(await call('packs:openDropped', { path: dale.zip })).toMatchObject({ ok: true });

      expect(JSON.stringify([main.replies, told])).not.toContain(shelf.root);
      await library.idle();
      await mounts.closeAll();
      library.close();
    } finally {
      shelf.remove();
      catalogue.remove();
    }
  },
);

// slow: it writes pack folders and a database file.
test(
  'a deleted pack goes to the recycle bin with no handle on it and leaves the library; a refusal changes nothing',
  { tags: ['security', 'slow'] },
  async () => {
    const shelf = packShelf();
    const catalogue = temporaryCatalogue();
    try {
      const named = (name: string, hash: string) =>
        shelf.pack(name, {
          contentHash: hash.repeat(64),
          manifest: { id: `pack-${hash}`, name: hash },
        });
      const kept = named('maps/kept', 'a');
      const going = named('maps/going', 'b');
      const outside = named('outside', 'c');
      const away = named('away', 'd');
      const main = harness(catalogue.folder);
      const { bin, call, dialog, library, mounts } = main;
      const listed = async () => {
        const { value } = await call('packs:list', { sort: 'name', limit: 200 });
        return (value as { rows: { item: number; name: string }[] }).rows;
      };
      const names = async () => (await listed()).map((row) => row.name);
      dialog.push(join(shelf.root, 'maps'), outside.folder, away.folder);
      await call('library:addRoot');
      await library.idle();
      await call('packs:openFolder');
      await call('packs:openFolder');
      await library.idle();
      const items = new Map((await listed()).map((row) => [row.name, row.item]));
      const remove = (name: string) => call('packs:delete', { item: items.get(name) });
      expect(await names()).toEqual(['a', 'b', 'c', 'd']);
      await call('packs:open', { item: items.get('b'), isBeside: false });

      bin.refuses = true;
      expect(await remove('b')).toMatchObject({ error: { code: 'pack.not-deleted' } });
      expect(existsSync(going.folder)).toBe(true);
      expect(await names()).toEqual(['a', 'b', 'c', 'd']);
      bin.refuses = false;

      await call('packs:open', { item: items.get('b'), isBeside: false });
      expect(await remove('b')).toMatchObject({ value: { outcome: 'recycled' } });
      expect(mounts.find('b'.repeat(16))).toBeUndefined();
      // One that was opened by itself takes its place in the library with it.
      expect(await remove('c')).toMatchObject({ value: { outcome: 'recycled' } });
      expect(bin.folders).toEqual([going.folder, outside.folder]);

      // Its drive is away: only the entry goes.
      await mounts.closeAll();
      rmSync(away.folder, { recursive: true });
      expect(await remove('d')).toMatchObject({ value: { outcome: 'forgotten' } });
      expect(bin.folders).toHaveLength(2);
      expect(await remove('d')).toMatchObject({ error: { code: 'pack.missing' } });

      await call('library:rescan');
      await library.idle();
      expect(await names()).toEqual(['a']);
      expect(existsSync(kept.folder)).toBe(true);
      expect(await call('library:listRoots')).toMatchObject({ value: { roots: [{ id: 1 }] } });
      expect(JSON.stringify(main.replies)).not.toContain(shelf.root);
      library.close();
    } finally {
      shelf.remove();
      catalogue.remove();
    }
  },
);
