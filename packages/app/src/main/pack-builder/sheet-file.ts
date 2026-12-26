/**
 * What the file is that a planner offers as a map sheet (M15-T04).
 *
 * @remarks
 * Owns: reading the start of the file, and which files make one sheet together.
 * Does not own: telling the formats and the files of a folder apart (`@miltiadis/packs`) or what follows (`../sheets/sheet-maker.ts`).
 * Runs in: Electron main. It lies here because only this folder loads code of `@miltiadis/packs`.
 */
import { open, stat } from 'node:fs/promises';
import { basename } from 'node:path';
import { findSheetFolder, recogniseSheet, SHEET_HEAD_BYTES } from '@miltiadis/packs';

/** A file by its first bytes, or a set of files that are one sheet: map tiles, or the pieces of a cut one. */
export interface SheetFile {
  readonly kind: ReturnType<typeof recogniseSheet> | 'tile-folder' | 'pieces' | 'too-many';
  /** Without its folder. */
  readonly name: string;
  readonly bytes: number;
}

/** Looks at the file or the folder at `path`; null for what is neither or cannot be read. */
export async function readSheetFile(path: string): Promise<SheetFile | null> {
  try {
    // Before it is opened: a pipe would hold up main.
    const facts = await stat(path);
    if (!facts.isFile() && !facts.isDirectory()) return null;
    const folder = await findSheetFolder(path);
    if (folder === 'too-many') return { kind: folder, name: basename(path), bytes: 0 };
    if (folder !== null) {
      const { kind, name, bytes } = folder;
      return { kind: kind === 'tiles' ? 'tile-folder' : kind, name, bytes };
    }
    const name = basename(path);
    if (facts.isDirectory()) return { kind: 'unknown', name, bytes: 0 };
    const handle = await open(path);
    try {
      const head = new Uint8Array(SHEET_HEAD_BYTES);
      const { bytesRead } = await handle.read(head, 0, head.length, 0);
      const { size: bytes } = await handle.stat();
      return { kind: recogniseSheet(head.subarray(0, bytesRead)), name, bytes };
    } finally {
      await handle.close();
    }
  } catch {
    return null;
  }
}
