/**
 * The handlers of the `library:*` channels (M1 plan 7.4).
 *
 * @remarks
 * Owns: the answers of the channels and the folder dialog of `library:addRoot`.
 * Does not own: the folders, the scan or the problems (`../../storage/`), the schemas
 * (`../../../ipc-contract/`) or the sender check (`../register.ts`).
 * Runs in: Electron main.
 *
 * SECURITY: the folder of `library:addRoot` is the one the person chose in main's own dialog; no
 * request carries a path and no reply holds one.
 */
import { err, ok } from '@miltiadis/domain';
import type { IpcError } from '../../../ipc-contract/errors.ts';
import {
  libraryAddRoot,
  libraryListProblems,
  libraryListRoots,
  libraryRemoveRoot,
  libraryRescan,
} from '../../../ipc-contract/library.ts';
import type { CatalogueCall } from '../../storage/operations.ts';
import type { RegisterChannel } from '../register.ts';

/** What the handlers need. */
export interface LibraryHandlerDeps {
  readonly catalogue: CatalogueCall;
  /** Main's folder dialog; `null` when the person closes it. */
  readonly chooseFolder: () => Promise<string | null>;
  /** The wall clock, Unix epoch milliseconds. */
  readonly now: () => number;
}

/** Registers the library channels. */
export function registerLibraryHandlers(register: RegisterChannel, deps: LibraryHandlerDeps): void {
  const { catalogue, chooseFolder, now } = deps;
  register(libraryListRoots, async () => ok(await catalogue('library.roots', {})));
  register(libraryAddRoot, async () => {
    const path = await chooseFolder();
    if (path === null) {
      return err<IpcError>({
        code: 'user.cancelled',
        message: `${libraryAddRoot.name}: cancelled`,
      });
    }
    return ok({ root: await catalogue('library.add', { path, nowMs: now() }) });
  });
  register(libraryRemoveRoot, async ({ rootId }) => {
    await catalogue('library.remove', { rootId });
    return ok({});
  });
  // Asked for by the person, so what was found damaged is checked again.
  register(libraryRescan, async () =>
    ok(await catalogue('library.scan', { force: true, nowMs: now() })),
  );
  register(libraryListProblems, async ({ after, limit }) =>
    ok(await catalogue('library.problems', { after, limit })),
  );
}
