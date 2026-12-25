/**
 * The fonts of a printed page, from the files of the renderer's build (ADR-0083).
 *
 * @remarks
 * Owns: finding a font whose name carries a hash there, and reading it once.
 * Does not own: which fonts a page has (`print-document.ts`).
 * Runs in: Electron main.
 */
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PRINT_FONTS } from './print-document.ts';
import type { PrintFile } from './print-files.ts';

/** The length of the hash that the build puts before the ending. */
const HASH_LENGTH = 8;

/** Makes the reader of the fonts in `folder`, the `assets` of the renderer's build. */
export function createPrintFonts(folder: string): () => Promise<ReadonlyMap<string, PrintFile>> {
  let fonts: ReadonlyMap<string, PrintFile> | undefined;
  return async () => {
    if (fonts !== undefined) return fonts;
    const built = await readdir(folder);
    const read = PRINT_FONTS.map(async ({ file }): Promise<[string, PrintFile]> => {
      const [stem = '', ending = ''] = file.split('.');
      const name = built.find(
        (entry) =>
          entry.startsWith(`${stem}-`) &&
          entry.endsWith(`.${ending}`) &&
          entry.length === file.length + 1 + HASH_LENGTH,
      );
      if (name === undefined) throw new Error('print.no-font');
      return [
        file,
        { type: 'font/woff2', body: new Uint8Array(await readFile(join(folder, name))) },
      ];
    });
    fonts = new Map(await Promise.all(read));
    return fonts;
  };
}
