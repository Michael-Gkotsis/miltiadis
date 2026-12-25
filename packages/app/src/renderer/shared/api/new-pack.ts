/**
 * "New pack from files" over the bridge (M2 plan 1.6, T26).
 *
 * @remarks
 * Owns: `createIpcNewPack`, the typed calls of the `newPack:*` channels and the event of their progress.
 * Does not own: the channels (`ipc-contract/new-pack.ts`), or reading and building (main).
 * Runs in: Electron renderer.
 */
import type { RequestOf } from '../../../ipc-contract/define-channel.ts';
import type { IpcReply } from '../../../ipc-contract/errors.ts';
import {
  newPackAddDropped,
  newPackBuild,
  newPackCancel,
  newPackChooseFiles,
  newPackPreview,
  newPackProgress,
  type NewPackProgress,
} from '../../../ipc-contract/new-pack.ts';
import type { Bridge } from '../../../preload/bridge.ts';
import { receive } from './receive.ts';

/** What the window asks while a planner makes a pack. */
export interface NewPack {
  readonly chooseFiles: () => Promise<IpcReply<typeof newPackChooseFiles>>;
  readonly addDropped: (files: readonly File[]) => Promise<IpcReply<typeof newPackAddDropped>>;
  readonly preview: (
    request: RequestOf<typeof newPackPreview>,
  ) => Promise<IpcReply<typeof newPackPreview>>;
  readonly build: (
    request: RequestOf<typeof newPackBuild>,
  ) => Promise<IpcReply<typeof newPackBuild>>;
  /** Stops what is under way; with `forget` main forgets the files too. */
  readonly cancel: (forget: boolean) => Promise<IpcReply<typeof newPackCancel>>;
  /** Calls `listener` while files are read or a pack is built; returns the function that stops it. */
  readonly onProgress: (listener: (progress: NewPackProgress) => void) => () => void;
}

/** Makes the calls that talk to main through `bridge`. */
export function createIpcNewPack(bridge: Bridge): NewPack {
  return {
    chooseFiles: () => receive(newPackChooseFiles, () => bridge.newPack.chooseFiles()),
    addDropped: (files) => receive(newPackAddDropped, () => bridge.newPack.addDropped(files)),
    preview: (request) => receive(newPackPreview, () => bridge.newPack.preview(request)),
    build: (request) => receive(newPackBuild, () => bridge.newPack.build(request)),
    cancel: (forget) => receive(newPackCancel, () => bridge.newPack.cancel(forget)),
    onProgress: (listener) =>
      bridge.newPack.onProgress((payload) => {
        const progress = newPackProgress.payload.safeParse(payload);
        if (progress.success) listener(progress.data);
      }),
  };
}
