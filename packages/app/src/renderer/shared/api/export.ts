/**
 * Saving a file over the bridge (M2 plan, T60).
 *
 * @remarks
 * Owns: `createIpcExport`, the typed call of `export:saveFile`.
 * Does not own: the channel (`ipc-contract/`) or what is saved.
 * Runs in: Electron renderer.
 */
import { exportSaveFile, type ExportKind } from '../../../ipc-contract/export.ts';
import type { IpcReply } from '../../../ipc-contract/errors.ts';
import type { Bridge } from '../../../preload/bridge.ts';
import { receive } from './receive.ts';

export interface FileExport {
  /** Asks the planner where to save `bytes`; `name` is what main proposes, without an extension. */
  readonly saveFile: (
    kind: ExportKind,
    name: string,
    bytes: Uint8Array,
  ) => Promise<IpcReply<typeof exportSaveFile>>;
}

/** Makes the export that talks to main through `bridge`. */
export function createIpcExport(bridge: Bridge): FileExport {
  return {
    saveFile: (kind, name, bytes) =>
      receive(exportSaveFile, () => bridge.export.saveFile(kind, name, bytes)),
  };
}
