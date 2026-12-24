/**
 * The library folders over the bridge (M1 plan 7.4).
 *
 * @remarks
 * Owns: `createIpcLibrary`, the typed calls of the `library:*` channels and the subscription to
 * `catalogue:changed`.
 * Does not own: the channels (`ipc-contract/`) or the folders (main).
 * Runs in: Electron renderer.
 */
import type { IpcReply } from '../../../ipc-contract/errors.ts';
import {
  libraryAddRoot,
  libraryListProblems,
  libraryListRoots,
  libraryRemoveRoot,
  libraryRescan,
} from '../../../ipc-contract/library.ts';
import type { RequestOf, ResponseOf } from '../../../ipc-contract/define-channel.ts';
import { catalogueChanged } from '../../../ipc-contract/packs.ts';
import type { Bridge } from '../../../preload/bridge.ts';
import { receive } from './receive.ts';

/** Why a place in a library folder could not be read, as `library:listProblems` says it. */
export type LibraryProblemCode = ResponseOf<typeof libraryListProblems>['rows'][number]['code'];

/** What the window asks of the library. */
export interface Library {
  readonly listRoots: () => Promise<IpcReply<typeof libraryListRoots>>;
  readonly addRoot: () => Promise<IpcReply<typeof libraryAddRoot>>;
  readonly removeRoot: (rootId: number) => Promise<IpcReply<typeof libraryRemoveRoot>>;
  readonly rescan: () => Promise<IpcReply<typeof libraryRescan>>;
  readonly listProblems: (
    query: RequestOf<typeof libraryListProblems>,
  ) => Promise<IpcReply<typeof libraryListProblems>>;
  /** Calls `listener` after the catalogue changed; returns the function that stops it. */
  readonly subscribe: (listener: () => void) => () => void;
}

/** Makes the library that talks to main through `bridge`. */
export function createIpcLibrary(bridge: Bridge): Library {
  return {
    listRoots: () => receive(libraryListRoots, () => bridge.library.listRoots()),
    addRoot: () => receive(libraryAddRoot, () => bridge.library.addRoot()),
    removeRoot: (rootId) => receive(libraryRemoveRoot, () => bridge.library.removeRoot(rootId)),
    rescan: () => receive(libraryRescan, () => bridge.library.rescan()),
    listProblems: ({ after, limit }) =>
      receive(libraryListProblems, () => bridge.library.listProblems(after, limit)),
    subscribe: (listener) =>
      bridge.library.onChanged((kinds) => {
        if (catalogueChanged.payload.safeParse({ kinds }).success) listener();
      }),
  };
}
