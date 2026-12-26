/**
 * Map sheets over the bridge (M15-T04).
 *
 * @remarks
 * Owns: `createIpcSheets`, the typed calls of the `sheets:*` channels.
 * Does not own: the channels (`ipc-contract/sheets.ts`), or reading, drawing and building (main).
 * Runs in: Electron renderer.
 */
import type { RequestOf } from '../../../ipc-contract/define-channel.ts';
import type { IpcReply } from '../../../ipc-contract/errors.ts';
import {
  sheetsBuild,
  sheetsCancel,
  sheetsChange,
  sheetsChoose,
  sheetsLook,
  sheetsPrepare,
  sheetsRemove,
  type SheetDrawing,
} from '../../../ipc-contract/sheets.ts';
import type { Bridge } from '../../../preload/bridge.ts';
import { receive } from './receive.ts';

/** Where the file of a sheet comes from: main's dialog, what was dropped, or the copy that a sheet kept. */
export type SheetOrigin =
  | { readonly by: 'dialog' }
  | { readonly by: 'drop'; readonly file: File }
  | { readonly by: 'sheet'; readonly mountId: string; readonly sheetId: string };

/** What the window asks for map sheets. Main works on one file at a time. */
export interface Sheets {
  readonly choose: (from: SheetOrigin) => Promise<IpcReply<typeof sheetsChoose>>;
  /** Without `layersOff` the page shows the layers that the file itself shows. */
  readonly look: (
    page: number,
    layersOff: readonly string[] | null,
  ) => Promise<IpcReply<typeof sheetsLook>>;
  /** For the pack `mountId`. `drawing` says how a PDF is drawn; null for a picture. */
  readonly prepare: (
    mountId: string,
    drawing: SheetDrawing | null,
  ) => Promise<IpcReply<typeof sheetsPrepare>>;
  readonly build: (request: RequestOf<typeof sheetsBuild>) => Promise<IpcReply<typeof sheetsBuild>>;
  /** Stops what is under way; with `forget` main forgets the file too. */
  readonly cancel: (forget: boolean) => Promise<IpcReply<typeof sheetsCancel>>;
  readonly change: (
    request: RequestOf<typeof sheetsChange>,
  ) => Promise<IpcReply<typeof sheetsChange>>;
  readonly remove: (mountId: string, sheetId: string) => Promise<IpcReply<typeof sheetsRemove>>;
}

/** Makes the calls that talk to main through `bridge`; not a part of `createApi`, as `createIpcNewPack`. */
export function createIpcSheets(bridge: Bridge = window.bridge): Sheets {
  return {
    choose: (from) =>
      receive(sheetsChoose, () =>
        bridge.sheets.choose(
          from.by,
          from.by === 'drop' ? from.file : null,
          from.by === 'sheet' ? { mountId: from.mountId, sheetId: from.sheetId } : null,
        ),
      ),
    look: (page, layersOff) => receive(sheetsLook, () => bridge.sheets.look(page, layersOff)),
    prepare: (mountId, drawing) =>
      receive(sheetsPrepare, () => bridge.sheets.prepare(mountId, drawing)),
    build: (request) => receive(sheetsBuild, () => bridge.sheets.build(request)),
    cancel: (forget) => receive(sheetsCancel, () => bridge.sheets.cancel(forget)),
    change: (request) => receive(sheetsChange, () => bridge.sheets.change(request)),
    remove: (mountId, sheetId) =>
      receive(sheetsRemove, () => bridge.sheets.remove(mountId, sheetId)),
  };
}
