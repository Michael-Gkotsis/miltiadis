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
  newPackAddKept,
  newPackAnswer,
  newPackBuild,
  newPackCancel,
  newPackChooseFiles,
  newPackPreview,
  type FilesPurpose,
} from '../../../ipc-contract/new-pack.ts';
import type { MakerFault } from '../../pack-builder/builder-call.ts';
import type { PackMaker } from '../../pack-builder/pack-maker.ts';
import type { RegisterChannel } from '../register.ts';

/** What the handlers need. */
export interface NewPackHandlerDeps {
  /** Each purpose has its own files and its own work. */
  readonly makers: Readonly<Record<FilesPurpose, PackMaker>>;
  /** Main's dialog for any number of files; empty when the person closes it. */
  readonly chooseFiles: () => Promise<readonly string[]>;
  /** The folder of an open pack; `undefined` when it is not open. */
  readonly folderOf: (mountId: string) => string | undefined;
}

const CODES = {
  cancelled: 'user.cancelled',
  'tools-missing': 'new-pack.tools-missing',
  failed: 'new-pack.failed',
} as const;

/** The reply for what the maker answered. */
export function reply<T>(channel: string, result: Result<T, MakerFault>): Result<T, IpcError> {
  if (result.ok) return result;
  return err({ code: CODES[result.error], message: `${channel}: ${result.error}` });
}

/** Registers the channels. */
export function registerNewPackHandlers(register: RegisterChannel, deps: NewPackHandlerDeps): void {
  const { makers, chooseFiles, folderOf } = deps;
  register(newPackChooseFiles, async ({ purpose }) => {
    const paths = await chooseFiles();
    const added = paths.length === 0 ? err('cancelled' as const) : await makers[purpose].add(paths);
    return reply(newPackChooseFiles.name, added.ok ? ok({ files: added.value }) : added);
  });
  register(newPackAddDropped, async ({ purpose, paths }) => {
    const added = await makers[purpose].add(paths);
    return reply(newPackAddDropped.name, added.ok ? ok({ files: added.value }) : added);
  });
  register(newPackAddKept, async ({ mountId }) => {
    const folder = folderOf(mountId);
    if (folder === undefined) {
      const message = `${newPackAddKept.name}: the pack is not open`;
      return err<IpcError>({ code: 'pack.missing', message });
    }
    return reply(newPackAddKept.name, await makers.pack.addKept(folder));
  });
  register(newPackAnswer, async ({ purpose, id, crs, shapes, layers }) => {
    const ofLayers = Object.fromEntries(layers.map((layer) => [layer.name, layer.shapes]));
    const answer = { crs, shapes, ...(layers.length > 0 ? { layers: ofLayers } : {}) };
    return reply(newPackAnswer.name, await makers[purpose].answer(id, answer));
  });
  register(newPackPreview, async (request) =>
    reply(newPackPreview.name, await makers[request.purpose].preview(request)),
  );
  register(newPackBuild, async (request) =>
    reply(newPackBuild.name, await makers.pack.build(request)),
  );
  register(newPackCancel, async ({ purpose, forget }) => {
    await makers[purpose].cancel(forget);
    return ok({});
  });
}
