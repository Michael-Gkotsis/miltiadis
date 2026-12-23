/**
 * The handlers of the `packs:*` channels (M1 plan 2.5, 7.4).
 *
 * @remarks
 * Owns: the answers of the channels, from an item id to the mounted pack, the folder dialog of
 * `packs:openFolder`, the record of what was opened and the pack events of the log.
 * Does not own: checking and mounting a pack (`../../packs/`), the catalogue that knows the ids
 * (`../../storage/`), the schemas (`../../../ipc-contract/`) or the sender check (`../register.ts`).
 * Runs in: Electron main.
 *
 * SECURITY: the renderer sends an item id and gets a mount id and a manifest. The folder stays in
 * main: no reply, no error message and no log record holds a path, and the only folder that does not
 * come from the catalogue is the one the person chose in main's own dialog.
 */
import { err, ok, type ItemId, type LogDiagnostic, type PackManifest } from '@miltiadis/domain';
import type { IpcError, PackErrorCode } from '../../../ipc-contract/errors.ts';
import {
  packsClose,
  packsGet,
  packsList,
  packsOpen,
  packsOpenFolder,
  packsRecent,
} from '../../../ipc-contract/packs.ts';
import { openPack } from '../../packs/open-pack.ts';
import type { PackMounts } from '../../packs/mounts.ts';
import type { OpenFile } from '../../packs/pack-file.ts';
import type { CatalogueCall } from '../../storage/operations.ts';
import type { RegisterChannel } from '../register.ts';

/** What the handlers need. */
export interface PackHandlerDeps {
  readonly catalogue: CatalogueCall;
  readonly mounts: PackMounts;
  /** Main's folder dialog; `null` when the person closes it. */
  readonly chooseFolder: () => Promise<string | null>;
  /** The wall clock, Unix epoch milliseconds. */
  readonly now: () => number;
  readonly log: LogDiagnostic;
  /** A test passes its own to watch the handles. */
  readonly open?: OpenFile;
}

/** Registers the pack channels. */
export function registerPackHandlers(register: RegisterChannel, deps: PackHandlerDeps): void {
  const { catalogue, mounts, chooseFolder, now, log, open } = deps;
  const failed = (code: PackErrorCode) => {
    log('warn', 'main', 'pack.open-failed', { code });
    return err<IpcError>({ code, message: `${packsOpen.name}: the pack was not opened` });
  };
  const cancelled = () =>
    err<IpcError>({ code: 'user.cancelled', message: `${packsOpenFolder.name}: cancelled` });

  /** Records an opened pack; a catalogue that refuses must not take the map away. */
  const opened = async (item: ItemId, manifest: PackManifest, startedMs: number) => {
    log('info', 'main', 'pack.opened', { layers: manifest.layers.length, ms: now() - startedMs });
    await catalogue('recent.touch', { item, nowMs: now() }).catch(() => undefined);
  };

  register(packsList, async (query) => ok(await catalogue('packs.list', query)));
  register(packsGet, async ({ item }) => {
    const found = await catalogue('packs.get', { item });
    return found === null
      ? err<IpcError>({ code: 'pack.missing', message: `${packsGet.name}: no such item` })
      : ok({ ...found, layers: [...found.layers], sources: [...found.sources] });
  });
  register(packsRecent, async ({ limit }) => ok(await catalogue('packs.recent', { limit })));

  register(packsOpen, async ({ item }) => {
    const startedMs = now();
    const place = await catalogue('packs.place', { item });
    if (place === null) return failed('pack.missing');
    // What `openPack` cannot see: an archive whose digest the library found wrong.
    if (place.damaged) return failed('pack.invalid');
    const pack = await openPack(place.folder, mounts, open);
    if (!pack.ok) return failed(pack.error);
    await opened(item, pack.value.manifest, startedMs);
    return ok(pack.value);
  });

  register(packsOpenFolder, async () => {
    const folder = await chooseFolder();
    if (folder === null) return cancelled();
    const startedMs = now();
    // Opened first, so a folder that is no pack is not added to the library.
    const pack = await openPack(folder, mounts, open);
    if (!pack.ok) return failed(pack.error);
    const added = await (async () => {
      const { item } = await catalogue('library.addPack', { path: folder, nowMs: now() });
      return { item, place: await catalogue('packs.place', { item }) };
    })().catch(async (error: unknown) => {
      // The window never learns this mount id, so nothing else would close it.
      await mounts.close(pack.value.mountId);
      throw error;
    });
    if (added.place?.damaged === true) {
      await mounts.close(pack.value.mountId);
      return failed('pack.invalid');
    }
    await opened(added.item, pack.value.manifest, startedMs);
    return ok({ item: added.item, ...pack.value });
  });

  register(packsClose, async ({ mountId }) => {
    await mounts.close(mountId);
    log('info', 'main', 'pack.closed', {});
    return ok({});
  });
}
