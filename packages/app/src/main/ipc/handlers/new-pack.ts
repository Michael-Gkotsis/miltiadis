/**
 * The handlers of the `newPack:*` channels (M2 plan 1.6, T26).
 *
 * @remarks
 * Owns: main's file dialog of "New pack from files" and the codes of the replies.
 * Does not own: files, previews and builds (`../../pack-builder/pack-maker.ts`), the schemas
 * (`../../../ipc-contract/new-pack.ts`) or the sender check (`../register.ts`).
 * Runs in: Electron main.
 */
import { err, ok, type Result } from '@miltiadis/domain';
import type { IpcError } from '../../../ipc-contract/errors.ts';
import {
  newPackAddDropped,
  newPackBuild,
  newPackCancel,
  newPackChooseFiles,
  newPackPreview,
} from '../../../ipc-contract/new-pack.ts';
import type { MakerFault, PackMaker } from '../../pack-builder/pack-maker.ts';
import type { RegisterChannel } from '../register.ts';

/** What the handlers need. */
export interface NewPackHandlerDeps {
  readonly maker: PackMaker;
  /** Main's dialog for any number of files; empty when the person closes it. */
  readonly chooseFiles: () => Promise<readonly string[]>;
}

const CODES = {
  cancelled: 'user.cancelled',
  'tools-missing': 'new-pack.tools-missing',
  failed: 'new-pack.failed',
} as const;

/** The reply for what the maker answered. */
function reply<T>(channel: string, result: Result<T, MakerFault>): Result<T, IpcError> {
  if (result.ok) return result;
  return err({ code: CODES[result.error], message: `${channel}: ${result.error}` });
}

/** Registers the channels. */
export function registerNewPackHandlers(register: RegisterChannel, deps: NewPackHandlerDeps): void {
  const { maker, chooseFiles } = deps;
  register(newPackChooseFiles, async () => {
    const paths = await chooseFiles();
    const added = paths.length === 0 ? err('cancelled' as const) : await maker.add(paths);
    return reply(newPackChooseFiles.name, added.ok ? ok({ files: added.value }) : added);
  });
  register(newPackAddDropped, async ({ paths }) => {
    const added = await maker.add(paths);
    return reply(newPackAddDropped.name, added.ok ? ok({ files: added.value }) : added);
  });
  register(newPackPreview, async (request) =>
    reply(newPackPreview.name, await maker.preview(request)),
  );
  register(newPackBuild, async (request) => reply(newPackBuild.name, await maker.build(request)));
  register(newPackCancel, async ({ forget }) => {
    await maker.cancel(forget);
    return ok({});
  });
}
