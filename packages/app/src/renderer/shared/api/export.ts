/**
 * Saving a file over the bridge (M2 plan, T60 and T102).
 *
 * @remarks
 * Owns: `createIpcExport`, the typed calls of `export:saveFile` and `export:video`.
 * Does not own: the channels (`ipc-contract/`) or what is saved.
 * Runs in: Electron renderer.
 */
import {
  exportSaveFile,
  exportVideo,
  type ExportKind,
  type VideoSaveStep,
} from '../../../ipc-contract/export.ts';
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
  /** Does one step of saving a video; after an error the unfinished file is gone. */
  readonly video: (step: VideoSaveStep) => Promise<IpcReply<typeof exportVideo>>;
}

/** Makes the export that talks to main through `bridge`. */
export function createIpcExport(bridge: Bridge): FileExport {
  return {
    saveFile: (kind, name, bytes) =>
      receive(exportSaveFile, () => bridge.export.saveFile(kind, name, bytes)),
    video: (step) => receive(exportVideo, () => bridge.export.video(step)),
  };
}
