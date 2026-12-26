import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { createPackMounts } from '../../packs/mounts.ts';
import { packShelf, recordingOpen } from '../../packs/pack-folder.testing.ts';
import { createRegisterChannel } from '../register.ts';
import type { CatalogueCall } from '../../storage/operations.ts';
import type { SenderEvent } from '../sender.ts';
import { registerPackHandlers } from './packs.ts';

/** The pack channels over `folders` (item 1 is the first), answers held to the contract. */
function harness(folders: readonly string[]) {
  const listeners = new Map<string, (event: SenderEvent, request: unknown) => Promise<unknown>>();
  const register = createRegisterChannel({
    ipcMain: { handle: (channel, listener) => void listeners.set(channel, listener) },
    isAllowedSender: () => true,
    report: () => undefined,
    validateResponses: true,
  });
  const mounts = createPackMounts();
  const files = recordingOpen();
  /** A catalogue that knows where each item lies, and nothing else. */
  const catalogue = ((op: string, { item }: { item: number }) => {
    const folder = folders[item - 1];
    const place = folder === undefined ? null : { folder, damaged: false };
    return Promise.resolve(op === 'packs.place' ? place : null);
  }) as unknown as CatalogueCall;
  registerPackHandlers(register, {
    catalogue,
    mounts,
    chooseFolder: () => Promise.resolve(null),
    chooseZip: () => Promise.resolve(null),
    packsFolder: '',
    addedFolder: '',
    unpacking: () => undefined,
    trash: () => Promise.resolve(),
    now: () => 0,
    log: () => undefined,
    open: files.open,
  });
  const replies: unknown[] = [];
  const call = async (channel: string, request: unknown): Promise<unknown> => {
    const reply = await listeners.get(channel)?.({ sender: null, senderFrame: null }, request);
    replies.push(reply);
    return reply;
  };
  return {
    mounts,
    files,
    replies,
    open: (item: number, isBeside = false) => call('packs:open', { item, isBeside }),
    close: (mountId: string, isBeside = false) => call('packs:close', { mountId, isBeside }),
  };
}

// `slow` (test-strategy Rule 4): about 70 ms against the 50 ms cap of a unit test; it opens real
// pack folders through the two channels.
test(
  'packs:open and packs:close hold at most two open packs, let those beside them give way, bind a mount id to one folder, give no path away and leak no handle',
  { tags: ['security', 'slow'] },
  async () => {
    const shelf = packShelf();
    try {
      const a = shelf.pack('a', { contentHash: 'a'.repeat(64) });
      // Another folder whose manifest claims the content of `a`.
      const claimsA = shelf.pack('claims-a', { contentHash: 'a'.repeat(64) });
      const b = shelf.pack('b', { contentHash: 'b'.repeat(64) });
      const c = shelf.pack('c', { contentHash: 'c'.repeat(64) });
      const broken = shelf.pack('broken', { contentHash: 'd'.repeat(64) });
      writeFileSync(join(broken.folder, 'basemap.pmtiles'), 'no');
      const [idA, idB, idC] = ['a', 'b', 'c'].map((digit) => digit.repeat(16)) as [
        string,
        string,
        string,
      ];
      const channels = harness([a, claimsA, b, c, broken].map((pack) => pack.folder));
      const { open, close, mounts, files } = channels;
      /** Two archives to a mounted pack, and the handles of nothing else are open. */
      const mounted = (...ids: string[]): void => {
        expect.soft([idA, idB, idC].filter((id) => mounts.find(id) !== undefined)).toEqual(ids);
        expect.soft(files.stillOpen(), `handles with ${String(ids)}`).toBe(2 * ids.length);
      };

      expect(await open(1)).toEqual({
        ok: true,
        value: { mountId: idA, manifest: a.manifest, patches: [], sheets: [] },
      });
      mounted(idA);
      expect.soft(await open(1)).toMatchObject({ ok: true, value: { mountId: idA } });
      mounted(idA);
      expect.soft(await open(2)).toMatchObject({ ok: false, error: { code: 'pack.invalid' } });
      mounted(idA);
      expect.soft(await open(3)).toMatchObject({ ok: true });
      mounted(idA, idB);
      expect
        .soft(await open(5))
        .toMatchObject({ ok: false, error: { code: 'pack.size-mismatch' } });
      expect.soft(await open(6)).toMatchObject({ ok: false, error: { code: 'pack.missing' } });
      mounted(idA, idB);
      // A third pack closes the one that was opened longest ago.
      expect.soft(await open(4)).toMatchObject({ ok: true });
      mounted(idB, idC);

      for (const id of [idB, idB, idA]) {
        expect.soft(await close(id)).toEqual({ ok: true, value: {} });
      }
      mounted(idC);
      // Once nothing holds the mount id, the other folder that claims it may take it.
      expect.soft(await open(2)).toMatchObject({ ok: true });
      mounted(idA, idC);

      // A pack that is only drawn beside takes no place of the two, and gives way to a copy that is opened.
      await close(idA);
      expect.soft(await open(1, true)).toMatchObject({ ok: true });
      expect.soft(await open(3)).toMatchObject({ ok: true });
      mounted(idA, idB, idC);
      expect.soft(await open(2, true)).toMatchObject({ ok: false });
      expect.soft(await open(2)).toMatchObject({ ok: true });
      mounted(idA, idB);
      // It is the one to work in now, so a late request to close the pack beside does not reach it.
      expect.soft(await close(idA, true)).toMatchObject({ ok: true });
      mounted(idA, idB);

      // Quitting closes everything, and a pack that was still being opened is not kept.
      await mounts.closeAll();
      mounted();
      expect.soft(await open(1)).toMatchObject({ ok: false });
      mounted();

      expect.soft(JSON.stringify(channels.replies)).not.toContain('miltiadis-packs-');
    } finally {
      shelf.remove();
    }
  },
);
