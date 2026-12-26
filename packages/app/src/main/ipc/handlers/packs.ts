/**
 * The handlers of the `packs:*` channels (M1 plan 2.5, 7.4).
 *
 * @remarks
 * Owns: the answers of the channels, from an item id to the mounted pack or to the recycle bin, the folder
 * dialog of `packs:openFolder`, one unpacking at a time with its progress and cancel, the record of what was
 * opened and the pack events of the log.
 * Does not own: checking and mounting a pack (`../../packs/`), the catalogue that knows the ids
 * (`../../storage/`), the schemas (`../../../ipc-contract/`) or the sender check (`../register.ts`).
 * Runs in: Electron main.
 *
 * SECURITY: the renderer sends an item id and gets a mount id and a manifest. The folder stays in
 * main: no reply, no error message and no log record holds a path. A place that does not come from the
 * catalogue is one that the person chose in main's own dialog or dropped on the window, and nothing in it
 * is changed: a zip is unpacked into the application's own folder. Only `packs:delete` takes files away,
 * the folder of an item of the catalogue, and only into the recycle bin, from where it can come back.
 */
import { open as openHandle, realpath, stat } from 'node:fs/promises';
import { basename } from 'node:path';
import {
  err,
  ok,
  type ItemId,
  type LogDiagnostic,
  type PackManifest,
  type Result,
} from '@miltiadis/domain';
import type { RequestOf, ResponseOf } from '../../../ipc-contract/define-channel.ts';
import type { IpcError, PackErrorCode, ZipErrorCode } from '../../../ipc-contract/errors.ts';
import {
  packsCancelUnpack,
  packsClose,
  packsDelete,
  packsGet,
  packsList,
  packsOpen,
  packsOpenDropped,
  packsOpenFolder,
  packsOpenOverview,
  packsOpenZip,
  packsRecent,
  type UnpackProgress,
} from '../../../ipc-contract/packs.ts';
import { openOverview, openPack } from '../../packs/open-pack.ts';
import type { PackMounts } from '../../packs/mounts.ts';
import { isAbsent, type OpenFile } from '../../packs/pack-file.ts';
import { readZippedPack } from '../../packs/unpack-pack.ts';
import type { CatalogueCall } from '../../storage/operations.ts';
import type { RegisterChannel } from '../register.ts';

/** What the handlers need. */
export interface PackHandlerDeps {
  readonly catalogue: CatalogueCall;
  readonly mounts: PackMounts;
  /** Main's folder dialog; `null` when the person closes it. */
  readonly chooseFolder: () => Promise<string | null>;
  /** Main's dialog for a zip; `null` when the person closes it. */
  readonly chooseZip: () => Promise<string | null>;
  /** The application's own library folder, for unpacked packs. */
  readonly packsFolder: string;
  /** Its folder for what was added to packs which cannot be written. */
  readonly addedFolder: string;
  readonly unpacking: (progress: UnpackProgress) => void;
  /** Moves a folder to the system's recycle bin; it rejects when that cannot be. */
  readonly trash: (folder: string) => Promise<void>;
  /** The wall clock, Unix epoch milliseconds. */
  readonly now: () => number;
  readonly log: LogDiagnostic;
  /** A test passes its own to watch the handles. */
  readonly open?: OpenFile;
}

/** How often the window hears of an unpacking, in milliseconds. */
const PROGRESS_MS = 100;

type OpenedItem = ResponseOf<typeof packsOpenFolder>;
type PackCursor = NonNullable<RequestOf<typeof packsList>['after']>;

/** Registers the pack channels. */
export function registerPackHandlers(register: RegisterChannel, deps: PackHandlerDeps): void {
  const { catalogue, mounts, chooseFolder, now, log } = deps;
  const options = { addedFolder: deps.addedFolder, openPath: deps.open };
  let unpacking: AbortController | null = null;
  const failed = (code: PackErrorCode | ZipErrorCode) => {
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

  register(packsOpen, async ({ item, isBeside }) => {
    const startedMs = now();
    const place = await catalogue('packs.place', { item });
    if (place === null) return failed('pack.missing');
    // What `openPack` cannot see: an archive whose digest the library found wrong.
    if (place.damaged) return failed('pack.invalid');
    const pack = await openPack(place.folder, mounts, { ...options, isBeside });
    if (!pack.ok) return failed(pack.error);
    if (!isBeside) await opened(item, pack.value.manifest, startedMs);
    return ok(pack.value);
  });

  register(packsOpenOverview, async ({ item }) => {
    const place = await catalogue('packs.place', { item });
    if (place === null) return failed('pack.missing');
    if (place.damaged) return failed('pack.invalid');
    const overview = await openOverview(place.folder, mounts, deps.open);
    return overview.ok ? ok(overview.value) : failed(overview.error);
  });

  /** Opens the pack folder at `folder` and adds it to the library. */
  const openFolder = async (folder: string): Promise<Result<OpenedItem, IpcError>> => {
    const startedMs = now();
    // Opened first, so a folder that is no pack is not added to the library.
    const pack = await openPack(folder, mounts, options);
    if (!pack.ok) {
      // Nobody works in it, but in the library it lies under the other packs.
      if (pack.error === 'pack.overview') {
        await catalogue('library.addPack', { path: folder, nowMs: now() });
      }
      return failed(pack.error);
    }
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
  };

  /** The folder of a pack of the library with this content that is whole; `null` when there is none. */
  const heldAt = async (contentHash: string): Promise<string | null> => {
    let after: PackCursor | undefined;
    do {
      const page = await catalogue('packs.list', { sort: 'name', after, limit: 200 });
      for (const row of page.rows) {
        if (row.contentHash !== contentHash || row.status !== 'ok') continue;
        const place = await catalogue('packs.place', { item: row.item });
        if (place !== null && !place.damaged) return place.folder;
      }
      after = page.next ?? undefined;
    } while (after !== undefined);
    return null;
  };

  /** Unpacks the pack in `zip`, unless the library holds it, and opens it. */
  const openZip = async (zip: string): Promise<Result<OpenedItem, IpcError>> => {
    // The window asks for one thing at a time; a second one would share the temporary folder.
    if (unpacking !== null) return cancelled();
    const stop = new AbortController();
    unpacking = stop;
    try {
      const handle = await openHandle(zip, 'r');
      try {
        const read = await readZippedPack(handle, (await handle.stat()).size);
        if (!read.ok) return read.error === 'cancelled' ? cancelled() : failed(read.error);
        const { manifest, bytes: totalBytes, unpack } = read.value;
        const held = await heldAt(manifest.contentHash);
        if (held !== null) return await openFolder(held);
        let toldMs = -Infinity;
        const progress = (doneBytes: number): void => {
          if (now() - toldMs < PROGRESS_MS && doneBytes < totalBytes) return;
          toldMs = now();
          deps.unpacking({ file: basename(zip), doneBytes, totalBytes });
        };
        progress(0);
        const folder = await unpack(deps.packsFolder, progress, stop.signal);
        if (!folder.ok) return folder.error === 'cancelled' ? cancelled() : failed(folder.error);
        await catalogue('library.add', { path: deps.packsFolder, nowMs: now() });
        return await openFolder(folder.value);
      } finally {
        await handle.close();
      }
    } catch (error) {
      if (isAbsent(error)) return failed('pack.missing');
      throw error;
    } finally {
      unpacking = null;
    }
  };

  register(packsOpenFolder, async () => {
    const folder = await chooseFolder();
    return folder === null ? cancelled() : openFolder(folder);
  });
  register(packsOpenZip, async () => {
    const zip = await deps.chooseZip();
    return zip === null ? cancelled() : openZip(zip);
  });
  register(packsOpenDropped, async ({ path }) => {
    const place = await stat(path).catch((error: unknown) => {
      if (isAbsent(error)) return null;
      throw error;
    });
    if (place === null) return failed('pack.missing');
    if (place.isDirectory()) return openFolder(path);
    return place.isFile() ? openZip(path) : failed('pack.missing');
  });
  register(packsCancelUnpack, () => {
    unpacking?.abort();
    return Promise.resolve(ok({}));
  });

  register(packsClose, async ({ mountId, isBeside }) => {
    await (isBeside ? mounts.closeBeside(mountId) : mounts.close(mountId));
    log('info', 'main', 'pack.closed', {});
    return ok({});
  });

  register(packsDelete, async ({ item }) => {
    const place = await catalogue('packs.place', { item });
    if (place === null) {
      return err<IpcError>({ code: 'pack.missing', message: `${packsDelete.name}: no such item` });
    }
    let outcome: ResponseOf<typeof packsDelete>['outcome'] = 'recycled';
    try {
      // An open file keeps Windows from moving the folder.
      await mounts.closeFolder(await realpath(place.folder));
      await deps.trash(place.folder);
    } catch (error) {
      // Of a pack that is gone, or on a drive that is not there, only the entry is left.
      if (!isAbsent(error)) {
        log('warn', 'main', 'pack.delete-failed', {});
        return err<IpcError>({ code: 'pack.not-deleted', message: `${packsDelete.name}: refused` });
      }
      outcome = 'forgotten';
    }
    await catalogue('packs.forget', { item });
    log('info', 'main', 'pack.deleted', {});
    return ok({ outcome });
  });
}
