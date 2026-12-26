/**
 * The handlers of the `newPack:*` channels (M2 plan 1.6, T26).
 *
 * @remarks
 * Owns: main's file dialog of "New pack from files" and the codes of the replies.
 * Does not own: files, previews and builds (`../../pack-builder/pack-maker.ts`), the schemas
 * (`../../../ipc-contract/new-pack.ts`) or the sender check (`../register.ts`).
 * Runs in: Electron main.
 */
import { err, ok, type ItemId, type Result } from '@miltiadis/domain';
import type { IpcError } from '../../../ipc-contract/errors.ts';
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
  newPackResume,
  newPackUnfinished,
  type FilesPurpose,
} from '../../../ipc-contract/new-pack.ts';
import type { PlacedPack } from '../../pack-builder/builder-messages.ts';
import { answerOf, type PackFault, type PackMaker } from '../../pack-builder/pack-maker.ts';
import type { RegisterChannel } from '../register.ts';

/** What the handlers need. */
export interface NewPackHandlerDeps {
  /** Each purpose has its own files and its own work. */
  readonly makers: Readonly<Record<FilesPurpose, PackMaker>>;
  /** Main's dialog for any number of files; empty when the person closes it. */
  readonly chooseFiles: () => Promise<readonly string[]>;
  /** The folder of an open pack; `undefined` when it is not open. */
  readonly folderOf: (mountId: string) => string | undefined;
  /** Where a pack of the library lies; null for one that is gone or cannot be read. */
  readonly placeOf: (item: ItemId) => Promise<PlacedPack | null>;
}

const CODES = {
  cancelled: 'user.cancelled',
  'tools-missing': 'new-pack.tools-missing',
  'files-missing': 'new-pack.files-missing',
  failed: 'new-pack.failed',
} as const;

/** The reply for what the maker answered. */
export function reply<T>(channel: string, result: Result<T, PackFault>): Result<T, IpcError> {
  if (result.ok) return result;
  return err({ code: CODES[result.error], message: `${channel}: ${result.error}` });
}

/** Registers the channels. */
export function registerNewPackHandlers(register: RegisterChannel, deps: NewPackHandlerDeps): void {
  const { makers, chooseFiles, folderOf, placeOf } = deps;
  /** Those of `items` that can be read, with their places. */
  const placed = async (items: readonly ItemId[]) => {
    const places = await Promise.all(
      items.map(async (item) => ({ item, place: await placeOf(item) })),
    );
    return places.flatMap(({ item, place }) => (place === null ? [] : [{ item, place }]));
  };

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
  register(newPackAnswer, async ({ purpose, id, ...said }) =>
    reply(newPackAnswer.name, await makers[purpose].answer(id, answerOf(said))),
  );
  register(newPackPreview, async (request) =>
    reply(newPackPreview.name, await makers[request.purpose].preview(request)),
  );
  register(newPackBuild, async (request) =>
    reply(newPackBuild.name, await makers.pack.build(request)),
  );
  register(newPackUnfinished, async () => ok(await makers.pack.unfinished()));
  register(newPackResume, async ({ id }) =>
    reply(newPackResume.name, await makers.pack.resume(id)),
  );
  register(newPackForgetArea, async ({ id }) => {
    await makers.pack.forgetArea(id);
    return ok({});
  });
  register(newPackLookAtJoin, async ({ items, area, picture }) => {
    const found = await placed(items);
    const packs = found.map(({ place }) => place);
    const looked = await makers.join.lookAtJoin(packs, { area, picture });
    if (!looked.ok || looked.value.size === null) return reply(newPackLookAtJoin.name, looked);
    const { size } = looked.value;
    const used = size.used.flatMap((i) => found[i]?.item ?? []);
    return ok({ ...looked.value, size: { ...size, used } });
  });
  register(newPackJoin, async ({ items, area, name }) => {
    const packs = (await placed(items)).map(({ place }) => place);
    return reply(newPackJoin.name, await makers.join.join(packs, { area, name }));
  });
  register(newPackCancel, async ({ purpose, forget }) => {
    await makers[purpose].cancel(forget);
    return ok({});
  });
}
