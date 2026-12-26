import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { err, type MapSheet } from '@miltiadis/domain';
import { expect, onTestFinished, test } from 'vitest';
import type { BuilderReply, BuilderRequest } from '../../pack-builder/builder-messages.ts';
import { shelfRoots } from '../../packs/beside-pack.ts';
import { createPackMounts } from '../../packs/mounts.ts';
import { openPack } from '../../packs/open-pack.ts';
import { anArchive, packShelf, recordingOpen } from '../../packs/pack-folder.testing.ts';
import { openFile } from '../../packs/pack-file.ts';
import type { PdfReader } from '../../sheets/pdf-reader.ts';
import { createSheetMaker } from '../../sheets/sheet-maker.ts';
import { openSheets } from '../../sheets/sheets.ts';
import { createRegisterChannel } from '../register.ts';
import type { SenderEvent } from '../sender.ts';
import { registerSheetHandlers } from './sheets.ts';

const DIGEST = 'a'.repeat(64);
const PLACED = { by: 'file' as const, crs: 'ED50 / UTM zone 34N' };
const TEXTS = { name: 'North', source: 'Own drawing', marking: '' };
const BUILT = {
  minZoom: 8,
  maxZoom: 15,
  pixelMm: 2100,
  extentE7: { minLonE7: 1, minLatE7: 1, maxLonE7: 2, maxLatE7: 2 },
};
const PICTURE = { size: [100, 80] as const, parts: [], hasAlpha: false, own: null };

const noPdf: PdfReader = {
  open: () => Promise.resolve(err('damaged')),
  look: () => Promise.resolve(err('damaged')),
  draw: () => Promise.resolve(err('damaged')),
  stop: () => undefined,
  close: () => undefined,
};

/** An open pack, the channels over it, and a builder process that is `answer`. */
async function harness(
  answer: (request: BuilderRequest, signal: AbortSignal) => Promise<BuilderReply>,
) {
  const shelf = packShelf();
  onTestFinished(() => {
    shelf.remove();
  });
  const pack = shelf.pack('north');
  const folder = (...names: string[]): string => join(shelf.root, ...names);
  const picture = folder('sheet of a planner.png');
  writeFileSync(picture, Buffer.from('\x89PNG\r\n\x1a\n and more', 'latin1'));
  const files = recordingOpen();
  const mounts = createPackMounts();
  const listeners = new Map<string, (event: SenderEvent, request: unknown) => Promise<unknown>>();
  const register = createRegisterChannel({
    ipcMain: { handle: (channel, listener) => void listeners.set(channel, listener) },
    isAllowedSender: () => true,
    report: () => undefined,
    validateResponses: true,
  });
  const maker = createSheetMaker({
    ask: (request, _tell, signal) => answer(request, signal),
    gdal: () => Promise.resolve(null),
    decodersFile: '',
    pdf: noPdf,
    filesFolder: folder('files'),
    viewsFolder: folder('views'),
    report: () => undefined,
  });
  const addedFolder = folder('app');
  const deps = { maker, mounts, addedFolder, open: files.open };
  registerSheetHandlers(register, { ...deps, chooseFile: () => Promise.resolve(picture) });
  const opened = await openPack(pack.folder, mounts, { openPath: files.open, addedFolder });
  if (!opened.ok) throw new Error(opened.error);
  const { mountId } = opened.value;
  const call = (channel: string, request: unknown): Promise<unknown> | undefined =>
    listeners.get(channel)?.({ sender: null, senderFrame: null }, request);
  const place = async (replaces: string | null = null) => {
    await call('sheets:choose', { from: { by: 'dialog' } });
    await call('sheets:prepare', { mountId, drawing: null });
    const wishes = { placed: PLACED, margin: null, isWhiteClear: true };
    return call('sheets:build', { mountId, replaces, ...TEXTS, ...wishes });
  };
  const served = (): string[] =>
    [...(mounts.find(mountId)?.keys() ?? [])].filter((path) => path.startsWith('sheets/'));
  return { pack, picture, folder, files, mounts, mountId, call, place, served };
}

/** A builder that writes an archive whose content is `seed`. */
const builds =
  (seed: () => number) =>
  (request: BuilderRequest): Promise<BuilderReply> => {
    if (request.kind === 'sheet-view') {
      return Promise.resolve({ kind: 'sheet-view', picture: PICTURE, lastZoom: 0, gathered: null });
    }
    if (request.kind !== 'sheet-build') throw new Error(request.kind);
    writeFileSync(request.tilesPath, anArchive(seed()));
    if (request.copyPath !== null)
      writeFileSync(request.copyPath, readFileSync(request.sourcePath));
    const tiles = { bytes: 4096, sha256: DIGEST };
    return Promise.resolve({ kind: 'sheet-build', built: BUILT, tiles, source: tiles });
  };

// `slow` (test-strategy Rule 4): real pack folders through the channels.
test(
  'sheets are added, renamed, placed anew and taken away, with their tiles served and no handle left',
  { tags: ['format', 'slow'] },
  async () => {
    let seed = 1;
    const { pack, picture, folder, call, place, served, files, mounts, mountId } = await harness(
      builds(() => seed),
    );
    const before = files.stillOpen();
    expect(await place()).toMatchObject({ value: { sheetId: 's0001', sheets: [TEXTS] } });
    expect(await place()).toMatchObject({ value: { sheetId: 's0002', sheets: { length: 2 } } });
    expect(served()).toEqual(['sheets/s0001/sheet.pmtiles', 'sheets/s0002/sheet.pmtiles']);

    const texts = { name: 'North, second edition', source: '', marking: 'Exercise' };
    expect(await call('sheets:change', { mountId, sheetId: 's0001', ...texts })).toMatchObject({
      value: { sheets: [texts, TEXTS] },
    });

    // The copy beside the pack is enough to place it anew, and its place in the order stays.
    const kept = { from: { by: 'sheet', mountId, sheetId: 's0001' } };
    expect(await call('sheets:choose', kept)).toMatchObject({
      value: { outcome: 'picture', file: { name: 'sheet of a planner.png' } },
    });
    seed = 9;
    expect(await place('s0001')).toMatchObject({
      value: { sheetId: 's0001', sheets: [TEXTS, {}] },
    });
    const sheets = join(pack.folder, 'sheets');
    expect([...readFileSync(join(sheets, 's0001', 'sheet.pmtiles'))]).toEqual([...anArchive(9)]);
    expect(readFileSync(join(sheets, 's0001', 'source'))).toEqual(readFileSync(picture));
    expect(readdirSync(sheets).sort()).toEqual(['s0001', 's0002']);
    expect(files.stillOpen()).toBe(before + 2);

    // A folder of tiles is one sheet, whichever of its files is chosen; fewer are a picture by chance.
    const tiles = folder('set of tiles', '15', '18000');
    mkdirSync(tiles, { recursive: true });
    const tile = readFileSync(picture);
    for (const row of [1, 2, 3]) writeFileSync(join(tiles, `${String(row)}.png`), tile);
    const drop = (path: string) => call('sheets:choose', { from: { by: 'drop', path } });
    const alone = { value: { outcome: 'picture', file: { name: '3.png', format: 'png' } } };
    expect(await drop(join(tiles, '3.png'))).toMatchObject(alone);
    writeFileSync(join(tiles, '4.png'), tile);
    const bytes = 4 * tile.length;
    const set = { value: { file: { name: 'set of tiles', format: 'tiles', bytes } } };
    expect(await drop(join(tiles, '3.png'))).toMatchObject(set);
    expect(await drop(folder('set of tiles'))).toMatchObject(set);
    expect(await drop(folder('set of tiles', '15'))).toMatchObject({
      value: { reason: 'unknown' },
    });

    // One that lies in the application's folder is placed anew there, which may be another disk.
    const added = folder('app', pack.manifest.id, 'sheets');
    mkdirSync(added, { recursive: true });
    renameSync(join(sheets, 's0001'), join(added, 's0001'));
    seed = 5;
    expect(await place('s0001')).toMatchObject({ value: { sheets: { length: 2 } } });
    expect([...readFileSync(join(added, 's0001', 'sheet.pmtiles'))]).toEqual([...anArchive(5)]);
    expect(readdirSync(sheets).sort()).toEqual(['s0002']);

    expect(await call('sheets:remove', { mountId, sheetId: 's0001' })).toMatchObject({
      value: { sheets: [{ sheetId: 's0002' }] },
    });
    expect(readdirSync(sheets)).toEqual(['s0002']);
    expect(files.stillOpen()).toBe(before + 1);
    await mounts.closeAll();
    expect(files.stillOpen()).toBe(0);
  },
);

test(
  'a sheet that is stopped or fails leaves nothing behind, and the one that it replaces stays',
  { tags: ['format', 'slow'] },
  async () => {
    const good = builds(() => 1);
    const begun = Promise.withResolvers<boolean>();
    let mode: 'good' | 'refuse' | 'wait' | 'stuck' = 'good';
    const { pack, folder, call, place, served } = await harness(async (request, signal) => {
      if (mode === 'stuck' && request.kind === 'sheet-build') {
        // The old sheet cannot be moved aside, as when another program holds it.
        mkdirSync(join(request.tilesPath, '..', '..', 'replaced', 'full'), { recursive: true });
        return good(request);
      }
      if (mode === 'good' || request.kind !== 'sheet-build') return good(request);
      writeFileSync(request.tilesPath, 'half');
      if (mode === 'wait') {
        begun.resolve(true);
        await new Promise((resolve) => {
          signal.addEventListener('abort', resolve);
        });
      }
      return { kind: 'refused', code: 'pack.gdal-failed', message: `${request.sourcePath}: bad` };
    });
    await place();
    mode = 'refuse';
    expect(await place('s0001')).toMatchObject({
      value: {
        outcome: 'refused',
        reason: 'failed',
        details: 'pack.gdal-failed\nsheet of a planner.png: bad',
      },
    });
    mode = 'stuck';
    expect(await place('s0001')).toMatchObject({ ok: false });
    expect(served()).toEqual(['sheets/s0001/sheet.pmtiles']);
    mode = 'wait';
    const stopped = place();
    await begun.promise;
    await call('sheets:cancel', { forget: true });
    expect(await stopped).toMatchObject({ error: { code: 'user.cancelled' } });
    expect(readdirSync(join(pack.folder, 'sheets'))).toEqual(['s0001']);
    expect(readFileSync(join(pack.folder, 'sheets', 's0001', 'sheet.pmtiles'))).toHaveLength(4096);
    expect([...readdirSync(folder('files')), ...readdirSync(folder('views'))]).toEqual([]);
  },
);

test(
  'only sheets of this pack are taken, none whose files lie elsewhere, and nothing is removed through a link',
  { tags: ['security', 'slow'] },
  async () => {
    const { pack, folder, call, place, mountId } = await harness(builds(() => 1));
    await place();
    const sheets = join(pack.folder, 'sheets');
    const record = JSON.parse(
      readFileSync(join(sheets, 's0001', 'sheet.json'), 'utf8'),
    ) as MapSheet;
    const write = (path: string, change: Partial<MapSheet>, tiles = anArchive(1)): void => {
      mkdirSync(path, { recursive: true });
      writeFileSync(join(path, 'sheet.json'), JSON.stringify({ ...record, ...change }));
      writeFileSync(join(path, 'sheet.pmtiles'), tiles);
    };
    write(join(sheets, 's0002'), { sheetId: 's0002', packId: 'another-pack' });
    write(join(sheets, 's0003'), { sheetId: 's0009' });
    write(join(sheets, 's0004'), { sheetId: 's0004' }, anArchive(1, 5000));
    write(join(sheets, 's0005'), { sheetId: 's0005' }, new Uint8Array(4096));
    const elsewhere = folder('elsewhere');
    write(elsewhere, { sheetId: 's0006' });
    symlinkSync(elsewhere, join(sheets, 's0006'), 'junction');

    const roots = shelfRoots(pack.folder, pack.manifest, folder('app'));
    const found = await openSheets(roots, pack.manifest, openFile);
    await Promise.all(found.map(({ file }) => file.handle.close()));
    expect(found.map(({ sheet }) => sheet.sheetId)).toEqual(['s0001']);

    await call('sheets:remove', { mountId, sheetId: 's0006' });
    expect(existsSync(join(sheets, 's0006'))).toBe(false);
    expect(readdirSync(elsewhere)).toHaveLength(2);
  },
);
