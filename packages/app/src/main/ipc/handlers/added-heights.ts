/**
 * The handlers of `packs:addHeights` and `packs:removeHeights` (M2 plan 4.16, T22).
 *
 * @remarks
 * Owns: the order of the work: a place for the heights, the builder, the open files of the mount and the
 * library, and the answer with everything that lies over the pack afterwards.
 * Does not own: where the heights lie (`../../packs/patches.ts`), cutting them out of the files
 * (`../../pack-builder/`), the mount table or the schemas (`../../../ipc-contract/packs.ts`).
 * Runs in: Electron main.
 *
 * SECURITY: the window names an open pack by its mount and the files by main's numbers. No reply holds a
 * path.
 */
import { err, ok, type PackManifest, type TerrainPatch } from '@miltiadis/domain';
import type { IpcError } from '../../../ipc-contract/errors.ts';
import { packsAddHeights, packsRemoveHeights } from '../../../ipc-contract/packs.ts';
import type { PackMaker } from '../../pack-builder/pack-maker.ts';
import type { PackMounts } from '../../packs/mounts.ts';
import { openFile, type OpenFile } from '../../packs/pack-file.ts';
import { shelfRoots } from '../../packs/beside-pack.ts';
import { openPatches, PATCH_SHELF, PATCHES } from '../../packs/patches.ts';
import { readPackManifest } from '../../packs/read-manifest.ts';
import type { CatalogueCall } from '../../storage/operations.ts';
import type { RegisterChannel } from '../register.ts';
import { reply } from './new-pack.ts';

/** What the handlers need. */
export interface AddedHeightsDeps {
  readonly maker: Pick<PackMaker, 'addHeights'>;
  readonly mounts: PackMounts;
  readonly catalogue: CatalogueCall;
  /** The application's folder for what was added to packs that cannot be written. */
  readonly addedFolder: string;
  /** The wall clock, Unix epoch milliseconds. */
  readonly now: () => number;
  /** A test passes its own to watch the handles. */
  readonly open?: OpenFile;
}

/** An open pack with the folders in which its added heights may lie. */
interface OpenedPack {
  readonly mountId: string;
  readonly realDir: string;
  readonly manifest: PackManifest;
  readonly roots: readonly [string, string];
}

/** Registers the channels. */
export function registerAddedHeights(register: RegisterChannel, deps: AddedHeightsDeps): void {
  const { maker, mounts, catalogue, addedFolder, now, open = openFile } = deps;

  const missing = (channel: string) =>
    err<IpcError>({ code: 'pack.missing', message: `${channel}: the pack is not open` });

  const packOf = async (mountId: string): Promise<OpenedPack | null> => {
    const realDir = mounts.folderOf(mountId);
    if (realDir === undefined) return null;
    const read = await readPackManifest(realDir, open);
    if (!read.ok) return null;
    const manifest = read.value;
    return { mountId, realDir, manifest, roots: shelfRoots(realDir, manifest, addedFolder) };
  };

  /** Serves what lies over the pack now, `except` one, and gives it back. */
  const serve = async (pack: OpenedPack, except?: string): Promise<TerrainPatch[]> => {
    const { mountId, realDir, manifest, roots } = pack;
    const found = await openPatches(roots, manifest, open, except);
    // A pack that was closed meanwhile has its heights on the disk and shows them when it is opened.
    await mounts.renew(PATCHES, {
      mountId,
      realDir,
      archives: new Map(found.map(({ path, file }) => [path, file])),
    });
    return found.map(({ patch }) => patch);
  };

  /** Brings the row of the pack up to date; the heights are there whether or not this works. */
  const index = async ({ realDir }: OpenedPack): Promise<void> => {
    await catalogue('library.addPack', { path: realDir, nowMs: now() }).catch(() => undefined);
  };

  register(packsAddHeights, async (request) => {
    const pack = await packOf(request.mountId);
    if (pack === null) return missing(packsAddHeights.name);
    const added = await maker.addHeights(
      pack.realDir,
      () => PATCH_SHELF.place(pack.roots),
      request,
    );
    if (!added.ok) return reply(packsAddHeights.name, added);
    if (added.value.outcome === 'failed') return ok(added.value);
    const patches = await serve(pack);
    await index(pack);
    return ok({ ...added.value, patches });
  });

  register(packsRemoveHeights, async ({ mountId, patchId }) => {
    const pack = await packOf(mountId);
    if (pack === null) return missing(packsRemoveHeights.name);
    // Closed first: Windows removes no file that is open.
    const patches = await serve(pack, patchId);
    await PATCH_SHELF.remove(pack.roots, patchId);
    await index(pack);
    return ok({ patches });
  });
}
