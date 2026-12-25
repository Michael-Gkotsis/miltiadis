/**
 * The map sheets that lie beside a pack: which there are, opening them and changing their record (M15-T04).
 *
 * @remarks
 * Owns: which sheets belong to a pack, `SHEET_SHELF`, the kind of folder that they lie in, and the names of
 * the files in it.
 * Does not own: finding, placing and removing the folders (`../packs/beside-pack.ts`), making a sheet
 * (`sheet-maker.ts`), the shape of `sheet.json` (`@miltiadis/domain`) or the open handles
 * (`../packs/mounts.ts`).
 * Runs in: Electron main.
 *
 * SECURITY: the pack folder comes from another person's machine. A sheet is taken only when its folder has
 * the fixed form of a number, its files lie inside by their real path, its record names this pack, and its
 * archive has the stated size and begins as one. Another is left out, and the pack opens without it.
 */
import { randomUUID } from 'node:crypto';
import { rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  MAP_SHEET_MAX_BYTES,
  MOST_SHEETS_SHOWN,
  parseMapSheet,
  type MapSheet,
  type PackManifest,
} from '@miltiadis/domain';
import { createShelf, isOwn } from '../packs/beside-pack.ts';
import { isPmtiles } from '../packs/listed-files.ts';
import { openPackFile, type OpenFile, type PackFile } from '../packs/pack-file.ts';
import { readAt } from '../protocol/pack-range.ts';

/** The folder of the sheets below the pack folder, and below the pack's folder of the application. */
export const SHEETS = 'sheets';

/** The files of a sheet. */
export const SHEET_FILES = {
  record: 'sheet.json',
  tiles: 'sheet.pmtiles',
  /** The copy of the file that it was made from. */
  source: 'source',
} as const;

/** The numbered folders of the sheets. */
export const SHEET_SHELF = createShelf({
  folder: SHEETS,
  letter: 's',
  record: SHEET_FILES.record,
  most: MOST_SHEETS_SHOWN,
});

/** A sheet with its open archive. */
interface OpenSheet {
  readonly sheet: MapSheet;
  /** Below the pack's address. */
  readonly path: string;
  readonly file: PackFile;
}

/** Reads the record of the sheet `id`; null when there is none that belongs to the pack `packId`. */
async function readRecord(
  root: string,
  id: string,
  packId: string,
  openPath: OpenFile,
): Promise<MapSheet | null> {
  const file = await openPackFile(root, `${SHEETS}/${id}/${SHEET_FILES.record}`, openPath);
  if (!file.ok) return null;
  const { handle, bytes } = file.value;
  try {
    if (bytes > MAP_SHEET_MAX_BYTES) return null;
    const content = new Uint8Array(bytes);
    const length = await readAt(handle, content, 0);
    const read = parseMapSheet(content.subarray(0, length));
    const isOfPack = read.ok && read.value.sheetId === id && read.value.packId === packId;
    return isOfPack ? read.value : null;
  } finally {
    await handle.close();
  }
}

/**
 * The sheets of a pack, but the one numbered `except`, in the order in which they were added, each with its
 * archive open. The caller closes the files.
 */
export async function openSheets(
  roots: readonly string[],
  { id: packId }: Pick<PackManifest, 'id'>,
  openPath: OpenFile,
  except?: string,
): Promise<OpenSheet[]> {
  const open: OpenSheet[] = [];
  try {
    for (const [id, root] of await SHEET_SHELF.list(roots)) {
      if (open.length === MOST_SHEETS_SHOWN) break;
      if (id === except) continue;
      const sheet = await readRecord(root, id, packId, openPath);
      if (sheet === null) continue;
      const path = `${SHEETS}/${id}/${SHEET_FILES.tiles}`;
      const file = await openPackFile(root, path, openPath);
      if (!file.ok) continue;
      if (file.value.bytes === sheet.picture.bytes && (await isPmtiles(file.value))) {
        open.push({ sheet, path, file: file.value });
      } else await file.value.handle.close();
    }
    return open;
  } catch (error) {
    await Promise.allSettled(open.map(({ file }) => file.handle.close()));
    throw error;
  }
}

/** The path of the kept copy of the sheet `id` and its record; null when there is no copy. */
export async function keptSource(
  roots: readonly string[],
  { id: packId }: Pick<PackManifest, 'id'>,
  id: string,
  openPath: OpenFile,
): Promise<{ readonly sheet: MapSheet; readonly path: string } | null> {
  const root = (await SHEET_SHELF.list(roots)).find(([name]) => name === id)?.[1];
  if (root === undefined) return null;
  const sheet = await readRecord(root, id, packId, openPath);
  if (sheet?.file.isKept !== true) return null;
  const parts = [SHEETS, id, SHEET_FILES.source] as const;
  const file = await openPackFile(root, parts.join('/'), openPath);
  if (!file.ok) return null;
  await file.value.handle.close();
  return { sheet, path: join(root, ...parts) };
}

/** Writes `change` into the record of the sheet `id`. An unknown sheet is ignored. */
export async function changeRecord(
  roots: readonly string[],
  { id: packId }: Pick<PackManifest, 'id'>,
  id: string,
  change: Pick<MapSheet, 'name' | 'source' | 'marking'>,
  openPath: OpenFile,
): Promise<void> {
  const root = (await SHEET_SHELF.list(roots)).find(([name]) => name === id)?.[1];
  if (root === undefined || !(await isOwn(root, SHEETS, id))) return;
  const sheet = await readRecord(root, id, packId, openPath);
  if (sheet === null) return;
  const path = join(root, SHEETS, id, SHEET_FILES.record);
  // Written beside it, so that the old record stays whole until the new one is.
  const part = `${path}.${randomUUID().slice(0, 8)}.tmp`;
  try {
    await writeFile(part, JSON.stringify({ ...sheet, ...change }), { flag: 'wx' });
    await rename(part, path);
  } finally {
    await rm(part, { force: true });
  }
}
