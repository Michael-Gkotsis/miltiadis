/**
 * The terrain packs over the bridge: the `PackCatalogue` port and the calls that open and close a
 * pack (M1 plan 2.4, 7.4).
 *
 * @remarks
 * Owns: `createIpcPacks`, the IPC adapter of `PackCatalogue`, held to the same port suite as the
 * SQL and in-memory adapters, and the typed calls beside it.
 * Does not own: the port (`@miltiadis/domain`), the channels (`ipc-contract/`) or the catalogue
 * (main).
 * Runs in: Electron renderer.
 *
 * A failed call of the port is a `DataError` that carries the IPC code, because the port's error
 * type is `DataError`.
 */
import {
  DataError,
  err,
  ok,
  type ExtentE7,
  type ItemId,
  type PackCatalogue,
  type PackSummary,
} from '@miltiadis/domain';
import type { RequestOf } from '../../../ipc-contract/define-channel.ts';
import type { IpcReply } from '../../../ipc-contract/errors.ts';
import {
  packsAddHeights,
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
  packsRemoveHeights,
  packUnpacking,
  type UnpackProgress,
} from '../../../ipc-contract/packs.ts';
import type { Bridge } from '../../../preload/bridge.ts';
import { receive } from './receive.ts';

/** The pack catalogue, and what only the window asks: recent, open and close. */
export interface Packs extends PackCatalogue {
  readonly recent: (limit: number) => Promise<IpcReply<typeof packsRecent>>;
  readonly open: (item: ItemId) => Promise<IpcReply<typeof packsOpen>>;
  /** Opens a pack that is only drawn beside the open one; the recent packs stay as they are. */
  readonly openBeside: (item: ItemId) => Promise<IpcReply<typeof packsOpen>>;
  /** Opens an overview, which is drawn under the open pack and those beside it. */
  readonly openOverview: (item: ItemId) => Promise<IpcReply<typeof packsOpenOverview>>;
  readonly openFolder: () => Promise<IpcReply<typeof packsOpenFolder>>;
  readonly openZip: () => Promise<IpcReply<typeof packsOpenZip>>;
  readonly openDropped: (file: File) => Promise<IpcReply<typeof packsOpenDropped>>;
  readonly cancelUnpack: () => Promise<IpcReply<typeof packsCancelUnpack>>;
  /** Calls `listener` while a zip is unpacked; returns the function that stops it. */
  readonly onUnpacking: (listener: (progress: UnpackProgress) => void) => () => void;
  readonly close: (mountId: string) => Promise<IpcReply<typeof packsClose>>;
  /** Closes a pack or an overview that is only drawn beside; one that was opened to work in meanwhile stays. */
  readonly closeBeside: (mountId: string) => Promise<IpcReply<typeof packsClose>>;
  /** Moves the pack to the recycle bin and takes it out of the library. */
  readonly delete: (item: ItemId) => Promise<IpcReply<typeof packsDelete>>;
  /** Puts better heights over a part of an open pack; `newPack.cancel('heights')` stops it. */
  readonly addHeights: (
    request: RequestOf<typeof packsAddHeights>,
  ) => Promise<IpcReply<typeof packsAddHeights>>;
  readonly removeHeights: (
    mountId: string,
    patchId: string,
  ) => Promise<IpcReply<typeof packsRemoveHeights>>;
}

/** Whether two boxes meet, edges included. */
function meets(a: ExtentE7, b: ExtentE7): boolean {
  return (
    a.minLonE7 <= b.maxLonE7 &&
    a.maxLonE7 >= b.minLonE7 &&
    a.minLatE7 <= b.maxLatE7 &&
    a.maxLatE7 >= b.minLatE7
  );
}

/** Makes the packs that talk to main through `bridge`. */
export function createIpcPacks(bridge: Bridge): Packs {
  const list: PackCatalogue['list'] = async ({ sort, after, limit }) => {
    const reply = await receive(packsList, () => bridge.packs.list(sort, after, limit));
    return reply.ok ? ok(reply.value) : err(new DataError(reply.error.code));
  };

  return {
    list,
    async get(item) {
      const reply = await receive(packsGet, () => bridge.packs.get(item));
      return reply.ok ? ok(reply.value) : err(new DataError(reply.error.code));
    },
    // The contract has no channel for a box: the list is read by name, which is the port's order,
    // and filtered here. A library is some tens of packs.
    async intersecting(extent) {
      const found: PackSummary[] = [];
      let after: Parameters<PackCatalogue['list']>[0]['after'];
      do {
        const page = await list({ sort: 'name', after, limit: 200 });
        if (!page.ok) return page;
        found.push(...page.value.rows.filter((row) => row.extent && meets(row.extent, extent)));
        after = page.value.next ?? undefined;
      } while (after !== undefined);
      return ok(found);
    },
    recent: (limit) => receive(packsRecent, () => bridge.packs.recent(limit)),
    open: (item) => receive(packsOpen, () => bridge.packs.open(item, false)),
    openBeside: (item) => receive(packsOpen, () => bridge.packs.open(item, true)),
    openOverview: (item) => receive(packsOpenOverview, () => bridge.packs.openOverview(item)),
    openFolder: () => receive(packsOpenFolder, () => bridge.packs.openFolder()),
    openZip: () => receive(packsOpenZip, () => bridge.packs.openZip()),
    openDropped: (file) => receive(packsOpenDropped, () => bridge.packs.openDropped(file)),
    cancelUnpack: () => receive(packsCancelUnpack, () => bridge.packs.cancelUnpack()),
    onUnpacking: (listener) =>
      bridge.packs.onUnpacking((payload) => {
        const progress = packUnpacking.payload.safeParse(payload);
        if (progress.success) listener(progress.data);
      }),
    close: (mountId) => receive(packsClose, () => bridge.packs.close(mountId, false)),
    closeBeside: (mountId) => receive(packsClose, () => bridge.packs.close(mountId, true)),
    delete: (item) => receive(packsDelete, () => bridge.packs.delete(item)),
    addHeights: (request) => receive(packsAddHeights, () => bridge.packs.addHeights(request)),
    removeHeights: (mountId, patchId) =>
      receive(packsRemoveHeights, () => bridge.packs.removeHeights(mountId, patchId)),
  };
}
