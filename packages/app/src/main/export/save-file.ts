/**
 * Saves a file that the planner exports, where the planner says (M2 plan, T60).
 *
 * @remarks
 * Owns: the name that is proposed, the check that a picture is one, and the writing.
 * Does not own: the save dialog (the composition root passes it) or what is exported (the renderer).
 * Runs in: Electron main.
 *
 * SECURITY: the bytes come from the renderer and the place from the person, in a dialog of main. The
 * proposed name cannot name a folder, a device or another kind of file.
 */
import { rm } from 'node:fs/promises';
import type { ExportKind } from '../../ipc-contract/export.ts';
import { diskSteps } from '../projects/disk-steps.ts';
import { openBeside } from './beside.ts';

export interface SaveFileRequest {
  readonly kind: ExportKind;
  readonly name: string;
  readonly bytes: Uint8Array;
}

export interface SaveFileDeps {
  /** Asks the person where to save; `null` when they cancel. */
  readonly chooseTarget: (suggestedName: string, kind: ExportKind) => Promise<string | null>;
}

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const SVG_START = new TextEncoder().encode('<svg ');
const LONGEST_NAME = 100;

/** `name` as a file name on Windows and Linux, with the extension `kind`. */
export function fileNameOf(name: string, kind: string): string {
  const plain = name
    .replaceAll(/[\p{C}\\/:*?"<>|]+/gu, ' ')
    .replaceAll(/\s+/g, ' ')
    .replaceAll(/^[ .]+/g, '');
  const short = plain
    .slice(0, LONGEST_NAME)
    // Not the first half of a character that takes two code units.
    .replaceAll(/[\uD800-\uDBFF]$/g, '')
    .replaceAll(/[ .]+$/g, '');
  // Windows keeps these names for devices, whatever extension follows.
  const isDevice = /^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(short);
  return `${short === '' || isDevice ? `export ${short}`.trim() : short}.${kind}`;
}

/**
 * Asks where to save, then writes the bytes there. Answers whether the file was saved.
 *
 * @throws The file system's error when the target cannot be written, and for a picture that is none.
 */
export async function saveExport(
  { chooseTarget }: SaveFileDeps,
  { kind, name, bytes }: SaveFileRequest,
): Promise<boolean> {
  const start = kind === 'png' ? PNG_MAGIC : kind === 'svg' ? SVG_START : [];
  if (start.some((byte, i) => bytes[i] !== byte)) {
    throw new Error('not a picture');
  }
  const target = await chooseTarget(fileNameOf(name, kind), kind);
  if (target === null) return false;
  const { file, path } = await openBeside(target);
  // A full disk then leaves the file that was there before as it was.
  try {
    try {
      await file.writeFile(bytes);
      await file.sync();
    } finally {
      await file.close();
    }
    await diskSteps.rename(path, target);
  } catch (error) {
    await rm(path, { force: true });
    throw error;
  }
  return true;
}
