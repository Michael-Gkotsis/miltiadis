/**
 * Where a pack of the library and the better heights that were added to it lie, for joining (M16 plan T11).
 *
 * @remarks
 * Owns: `createPackPlace`, from the number of a row to checked folders.
 * Does not own: the checks (`../packs/`) or reading the pack, which the builder process does.
 * Runs in: Electron main.
 *
 * SECURITY: a pack folder comes from another person's machine. The builder gets only folders whose manifest this
 * version shows, and files and added heights that are what they say and lie where they should: a link that leads
 * out of the pack is refused, as when it is opened.
 */
import { realpath } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { ItemId } from '@miltiadis/domain';
import { shelfRoots } from '../packs/beside-pack.ts';
import { hasListedFiles } from '../packs/open-pack.ts';
import { openPatches } from '../packs/patches.ts';
import { isAbsent, openFile } from '../packs/pack-file.ts';
import { readPackManifest } from '../packs/read-manifest.ts';
import type { CatalogueCall } from '../storage/operations.ts';
import type { PlacedPack } from './builder-messages.ts';

/** What `createPackPlace` needs. */
export interface PackPlaceDeps {
  readonly catalogue: CatalogueCall;
  /** The folder of the application for what was added to packs which cannot be written. */
  readonly addedFolder: string;
}

/** Makes the search for the folders of a pack; it gives null for one that is gone, damaged or not readable. */
export function createPackPlace({
  catalogue,
  addedFolder,
}: PackPlaceDeps): (item: ItemId) => Promise<PlacedPack | null> {
  return async (item) => {
    const place = await catalogue('packs.place', { item });
    if (place === null || place.damaged) return null;
    let folder: string;
    try {
      folder = await realpath(place.folder);
    } catch (error) {
      if (isAbsent(error)) return null;
      throw error;
    }
    const read = await readPackManifest(folder, openFile);
    if (!read.ok || !(await hasListedFiles(folder, read.value, openFile))) return null;
    const roots = shelfRoots(folder, read.value, addedFolder);
    const added = await openPatches(roots, read.value, openFile);
    await Promise.all(added.map(({ file }) => file.handle.close()));
    return { folder, patches: added.map(({ root, path }) => dirname(join(root, path))) };
  };
}
