/**
 * A throw-away catalogue folder for one database test.
 *
 * @remarks
 * Owns: making and removing the folder. Imported by tests only, so no build holds it.
 * Does not own: what a test puts in it.
 * Runs in: Node 24 and 26 (tests).
 */
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Makes an empty temporary folder; `folder` is the catalogue folder inside it (not yet made). */
export function temporaryCatalogue(): { folder: string; remove: () => void } {
  // The native realpath spells a Windows 8.3 short name in full.
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), 'miltiadis-catalogue-')));
  return {
    folder: join(root, 'catalogue'),
    remove: () => {
      rmSync(root, { recursive: true, force: true });
    },
  };
}
