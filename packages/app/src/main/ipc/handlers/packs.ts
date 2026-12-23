/**
 * The handlers of `packs:open` and `packs:close` (M1 plan 7.4).
 *
 * @remarks
 * Owns: the answers of the two channels and the port by which an item id becomes a pack folder.
 * Does not own: checking and mounting a pack (`../../packs/`), the catalogue that knows the ids, the
 * schemas (`../../../ipc-contract/`) or the sender check (`../register.ts`).
 * Runs in: Electron main.
 *
 * SECURITY: the renderer sends an item id and gets a mount id and a manifest. The folder stays in
 * main: no reply and no error message holds a path.
 */
import { err, ok } from '@miltiadis/domain';
import type { IpcError, PackErrorCode } from '../../../ipc-contract/errors.ts';
import { packsClose, packsOpen, type ItemId } from '../../../ipc-contract/packs.ts';
import { openPack } from '../../packs/open-pack.ts';
import type { PackMounts } from '../../packs/mounts.ts';
import type { OpenFile } from '../../packs/pack-file.ts';
import type { RegisterChannel } from '../register.ts';

/** Where the pack of a catalogue item lies. */
export interface PackFolders {
  /** The pack folder of `item`, or `null` when the catalogue has no such pack. */
  folderOf(item: ItemId): Promise<string | null>;
}

/** What the handlers need. */
export interface PackHandlerDeps {
  readonly folders: PackFolders;
  readonly mounts: PackMounts;
  /** A test passes its own to watch the handles. */
  readonly open?: OpenFile;
}

/** Registers the pack channels. */
export function registerPackHandlers(
  register: RegisterChannel,
  { folders, mounts, open }: PackHandlerDeps,
): void {
  const failed = (code: PackErrorCode) =>
    err<IpcError>({ code, message: `${packsOpen.name}: the pack was not opened` });

  register(packsOpen, async ({ item }) => {
    const folder = await folders.folderOf(item);
    if (folder === null) return failed('pack.missing');
    const opened = await openPack(folder, mounts, open);
    return opened.ok ? ok(opened.value) : failed(opened.error);
  });
  register(packsClose, async ({ mountId }) => {
    await mounts.close(mountId);
    return ok({});
  });
}
