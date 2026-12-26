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
  newPackAddKept,
  newPackAnswer,
  newPackBuild,
  newPackCancel,
  newPackChooseFiles,
  newPackForgetArea,
  newPackJoin,
  newPackLookAtJoin,
  newPackPreview,
  newPackProgress,
  newPackResume,
  newPackUnfinished,
  type FilesPurpose,
  type NewPackProgress,
} from '../../../ipc-contract/new-pack.ts';
import type { Bridge } from '../../../preload/bridge.ts';
import { receive } from './receive.ts';

/** What the window asks while a planner joins packs of the library. */
export interface JoinPacks {
  readonly lookAtJoin: (
    request: RequestOf<typeof newPackLookAtJoin>,
  ) => Promise<IpcReply<typeof newPackLookAtJoin>>;
  readonly join: (request: RequestOf<typeof newPackJoin>) => Promise<IpcReply<typeof newPackJoin>>;
}

/** What the window asks while a planner makes a pack, or chooses files with better heights for one. */
export interface NewPack {
  /** Asks for more files; `kept` are the numbers of those that are still in the list. */
  readonly chooseFiles: (
    purpose: FilesPurpose,
    kept: readonly number[],
  ) => Promise<IpcReply<typeof newPackChooseFiles>>;
  readonly addDropped: (
    purpose: FilesPurpose,
    kept: readonly number[],
    files: readonly File[],
  ) => Promise<IpcReply<typeof newPackAddDropped>>;
  /** Reads the files that an open pack kept; those of before are forgotten. */
  readonly addKept: (mountId: string) => Promise<IpcReply<typeof newPackAddKept>>;
  /** Reads one file again with what the planner says of it. */
  readonly answer: (
    request: RequestOf<typeof newPackAnswer>,
  ) => Promise<IpcReply<typeof newPackAnswer>>;
  readonly preview: (
    request: RequestOf<typeof newPackPreview>,
  ) => Promise<IpcReply<typeof newPackPreview>>;
  readonly build: (
    request: RequestOf<typeof newPackBuild>,
  ) => Promise<IpcReply<typeof newPackBuild>>;
  /** The large areas whose packs are not all built. */
  readonly unfinished: () => Promise<IpcReply<typeof newPackUnfinished>>;
  /** Reads the files of such an area again; those of before are forgotten. */
  readonly resume: (id: string) => Promise<IpcReply<typeof newPackResume>>;
  readonly forgetArea: (id: string) => Promise<IpcReply<typeof newPackForgetArea>>;
  /** Stops what is under way for `purpose`; with `forget` main forgets the files too. */
  readonly cancel: (
    purpose: FilesPurpose,
    forget: boolean,
  ) => Promise<IpcReply<typeof newPackCancel>>;
  /** Calls `listener` while files of `purpose` are read or built from; returns the function that stops it. */
  readonly onProgress: (
    purpose: FilesPurpose,
    listener: (progress: NewPackProgress) => void,
  ) => () => void;
}

/**
 * Makes the calls that talk to main through `bridge`. The widget with the pack makes them, not `createApi`:
 * the start of the application need not load them.
 */
export function createIpcNewPack(bridge: Bridge = window.bridge): NewPack & JoinPacks {
  return {
    chooseFiles: (purpose, kept) =>
      receive(newPackChooseFiles, () => bridge.newPack.chooseFiles(purpose, kept)),
    addDropped: (purpose, kept, files) =>
      receive(newPackAddDropped, () => bridge.newPack.addDropped(purpose, kept, files)),
    addKept: (mountId) => receive(newPackAddKept, () => bridge.newPack.addKept(mountId)),
    answer: (request) => receive(newPackAnswer, () => bridge.newPack.answer(request)),
    preview: (request) => receive(newPackPreview, () => bridge.newPack.preview(request)),
    build: (request) => receive(newPackBuild, () => bridge.newPack.build(request)),
    lookAtJoin: (request) => receive(newPackLookAtJoin, () => bridge.newPack.lookAtJoin(request)),
    join: (request) => receive(newPackJoin, () => bridge.newPack.join(request)),
    unfinished: () => receive(newPackUnfinished, () => bridge.newPack.unfinished()),
    resume: (id) => receive(newPackResume, () => bridge.newPack.resume(id)),
    forgetArea: (id) => receive(newPackForgetArea, () => bridge.newPack.forgetArea(id)),
    cancel: (purpose, forget) =>
      receive(newPackCancel, () => bridge.newPack.cancel(purpose, forget)),
    onProgress: (purpose, listener) =>
      bridge.newPack.onProgress((payload) => {
        const told = newPackProgress.payload.safeParse(payload);
        if (told.success && told.data.purpose === purpose) listener(told.data.progress);
      }),
  };
}
