/**
 * What the file is that a planner offers as a map sheet (M15-T04).
 *
 * @remarks
 * Owns: reading the start of the file.
 * Does not own: telling the formats apart (`@miltiadis/packs`) or what follows (`../sheets/sheet-maker.ts`).
 * Runs in: Electron main. It lies here because only this folder loads code of `@miltiadis/packs`.
 */
import { open, stat } from 'node:fs/promises';
import { recogniseSheet, SHEET_HEAD_BYTES } from '@miltiadis/packs';

/** A file by its first bytes. */
export interface SheetFile {
  readonly kind: ReturnType<typeof recogniseSheet>;
  readonly bytes: number;
}

/** Reads the start of the file at `path`; null for what is no file or cannot be read. */
export async function readSheetFile(path: string): Promise<SheetFile | null> {
  try {
    // Before it is opened: a pipe would hold up main.
    if (!(await stat(path)).isFile()) return null;
    const handle = await open(path);
    try {
      const head = new Uint8Array(SHEET_HEAD_BYTES);
      const { bytesRead } = await handle.read(head, 0, head.length, 0);
      const { size: bytes } = await handle.stat();
      return { kind: recogniseSheet(head.subarray(0, bytesRead)), bytes };
    } finally {
      await handle.close();
    }
  } catch {
    return null;
  }
}
