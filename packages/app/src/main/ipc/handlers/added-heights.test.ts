import { existsSync, mkdirSync, readdirSync, renameSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { ok, type TerrainPatch } from '@miltiadis/domain';
import { expect, onTestFinished, test } from 'vitest';
import type { PackMaker } from '../../pack-builder/pack-maker.ts';
import { createPackMounts } from '../../packs/mounts.ts';
import { openPack } from '../../packs/open-pack.ts';
import { addGrid, packShelf, recordingOpen, writePatch } from '../../packs/pack-folder.testing.ts';
import { openFile } from '../../packs/pack-file.ts';
import { shelfRoots } from '../../packs/beside-pack.ts';
import { openPatches, PATCH_SHELF } from '../../packs/patches.ts';
import type { CatalogueCall } from '../../storage/operations.ts';
import { createRegisterChannel } from '../register.ts';
import type { SenderEvent } from '../sender.ts';
import { registerAddedHeights } from './added-heights.ts';

function aPack() {
  const shelf = packShelf();
  onTestFinished(() => {
    shelf.remove();
  });
  return { shelf, pack: addGrid(shelf.pack('north')), appFolder: join(shelf.root, 'app') };
}

const idsOf = (patches: readonly { readonly patch: TerrainPatch }[]): string[] =>
  patches.map(({ patch }) => patch.patchId);

// `slow` (test-strategy Rule 4): real pack folders through the two channels.
test(
  'heights are added to an open pack and taken away again, with the files served and no handle left',
  { tags: ['format', 'slow'] },
  async () => {
    const { pack, appFolder } = aPack();
    const listeners = new Map<string, (event: SenderEvent, request: unknown) => Promise<unknown>>();
    const register = createRegisterChannel({
      ipcMain: { handle: (channel, listener) => void listeners.set(channel, listener) },
      isAllowedSender: () => true,
      report: () => undefined,
      validateResponses: true,
    });
    const mounts = createPackMounts();
    const files = recordingOpen();
    const indexed: unknown[] = [];
    const maker: Pick<PackMaker, 'addHeights'> = {
      async addHeights(_packDir, makePlace) {
        const place = await makePlace();
        if (place === null) throw new Error('no place');
        const built = join(place.temporary, 'patch');
        writePatch(pack, built, place.id);
        await place.keep(built);
        return ok({ outcome: 'added', patchId: place.id });
      },
    };
    registerAddedHeights(register, {
      maker,
      mounts,
      catalogue: ((op: string) => Promise.resolve(indexed.push(op))) as unknown as CatalogueCall,
      addedFolder: appFolder,
      now: () => 0,
      open: files.open,
    });
    const call = (channel: string, request: unknown): Promise<unknown> | undefined =>
      listeners.get(channel)?.({ sender: null, senderFrame: null }, request);

    const mountId = pack.manifest.contentHash.slice(0, 16);
    const request = {
      mountId,
      files: [1],
      name: 'Mound',
      acquiredOn: null,
      verticalDatum: 'EPSG:5714',
      source: { title: 'Survey', licence: 'CC0-1.0', attribution: '' },
      verticalErrorMm: 100,
      isPublishedError: false,
    };
    expect(await call('packs:addHeights', request)).toMatchObject({
      error: { code: 'pack.missing' },
    });

    const opened = await openPack(pack.folder, mounts, {
      openPath: files.open,
      addedFolder: appFolder,
    });
    expect(opened).toMatchObject({ ok: true, value: { mountId, patches: [] } });
    const before = files.stillOpen();
    const served = (): (string | undefined)[] =>
      [...(mounts.find(mountId)?.keys() ?? [])].filter((path) => path.startsWith('patches/'));

    for (const [i, id] of ['p0001', 'p0002'].entries()) {
      expect(await call('packs:addHeights', request)).toMatchObject({
        value: { outcome: 'added', patchId: id, patches: { length: i + 1 } },
      });
    }
    expect(served()).toEqual(['patches/p0001/elevation.tgs', 'patches/p0002/elevation.tgs']);
    expect(files.stillOpen()).toBe(before + 2);

    expect(await call('packs:removeHeights', { mountId, patchId: 'p0001' })).toMatchObject({
      value: { patches: [{ patchId: 'p0002' }] },
    });
    expect(existsSync(join(pack.folder, 'patches', 'p0001'))).toBe(false);
    expect(served()).toEqual(['patches/p0002/elevation.tgs']);
    expect(files.stillOpen()).toBe(before + 1);
    expect(indexed).toHaveLength(3);
    await mounts.closeAll();
    expect(files.stillOpen()).toBe(0);
  },
);

test(
  'only heights made for this pack are taken, and none whose files lie elsewhere',
  { tags: ['security', 'slow'] },
  async () => {
    const { shelf, pack, appFolder } = aPack();
    const patches = join(pack.folder, 'patches');
    const roots = shelfRoots(pack.folder, pack.manifest, appFolder);
    writePatch(pack, join(patches, 'p0001'), 'p0001');
    writePatch(pack, join(patches, 'p0002'), 'p0002', { packId: 'another-pack' });
    writePatch(pack, join(patches, 'p0003'), 'p0003', { frameHash: 'f'.repeat(64) });
    writePatch(pack, join(patches, 'p0004'), 'p0004', { verticalDatum: 'EPSG:5621' });
    writePatch(pack, join(patches, 'p0005'), 'p0009');
    writePatch(pack, join(patches, 'extra'), 'p0006');
    // One that leads out of the pack folder.
    writePatch(pack, join(shelf.root, 'elsewhere'), 'p0007');
    symlinkSync(join(shelf.root, 'elsewhere'), join(patches, 'p0007'), 'junction');
    writePatch(pack, join(roots[1], 'patches', 'p0008'), 'p0008');

    const found = await openPatches(roots, pack.manifest, openFile);
    await Promise.all(found.map(({ file }) => file.handle.close()));
    expect(idsOf(found)).toEqual(['p0001', 'p0008']);

    // The next number is above every one that is taken, wherever it lies, and what a crash left goes.
    mkdirSync(join(patches, '.building', 'half'), { recursive: true });
    const place = await PATCH_SHELF.place(roots);
    expect(place).toMatchObject({ id: 'p0009', temporary: join(patches, '.building') });
    expect(existsSync(join(patches, '.building', 'half'))).toBe(false);
  },
);

test(
  'nothing is written or removed through a link in the pack folder',
  { tags: ['security', 'slow'] },
  async () => {
    const { shelf, pack, appFolder } = aPack();
    const patches = join(pack.folder, 'patches');
    const roots = shelfRoots(pack.folder, pack.manifest, appFolder);
    const elsewhere = join(shelf.root, 'elsewhere');
    writePatch(pack, join(elsewhere, 'p0003'), 'p0003');
    mkdirSync(join(elsewhere, '.building'));
    const before = readdirSync(elsewhere, { recursive: true });

    symlinkSync(elsewhere, patches, 'junction');
    await PATCH_SHELF.remove(roots, 'p0003');
    expect(await PATCH_SHELF.place(roots)).toMatchObject({
      temporary: join(roots[1], 'patches', '.building'),
    });
    // A single patch that is a link: the link goes, and what it leads to stays.
    renameSync(patches, join(shelf.root, 'link'));
    mkdirSync(patches);
    symlinkSync(join(elsewhere, 'p0003'), join(patches, 'p0003'), 'junction');
    await PATCH_SHELF.remove(roots, 'p0003');
    expect(readdirSync(patches)).toEqual([]);
    expect(readdirSync(elsewhere, { recursive: true })).toEqual(before);
  },
);
