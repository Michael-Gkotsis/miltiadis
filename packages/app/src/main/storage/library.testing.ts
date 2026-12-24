/**
 * A catalogue over a temporary database file and the library operations, for the tests of storage
 * and of the channels. Imported by tests only, so no build holds it.
 *
 * @remarks
 * Owns: `openLibrary`: the database opened as the application opens it, the operations over it and
 * what they reported.
 * Does not own: the pack folders (`../packs/pack-folder.testing.ts`).
 * Runs in: Node 24 and 26 (tests).
 */
import type { OpenFile } from '../packs/pack-file.ts';
import type { LibraryReport } from './indexers/library-scan.ts';
import { closeCatalogue, openCatalogue } from './open.ts';
import { createCatalogueOperations } from './operations.ts';

/** The time every row is written with, so that two readings of one library are the same. */
export const NOW_MS = 1_800_000_000_000;

/** Opens the catalogue of `folder` and makes the operations over it. */
export function openLibrary(folder: string, open?: OpenFile) {
  const opened = openCatalogue({
    folder,
    nowMs: NOW_MS,
    appVersion: '0.0.0',
    freshInstallId: '00000000-0000-4000-8000-000000000001',
    elapsedMs: () => 0,
  });
  if (!opened.ok) throw new Error(opened.code);
  const reports: LibraryReport[] = [];
  const counts = { changed: 0 };
  const operations = createCatalogueOperations(opened.driver, {
    validateRows: true,
    open,
    report: (entry) => reports.push(entry),
    changed: () => (counts.changed += 1),
    localChanged: () => undefined,
  });
  return {
    driver: opened.driver,
    ...operations,
    reports,
    counts,
    /** Every pack by name, as `[name, status]`. */
    async statuses(): Promise<[string, string][]> {
      const { rows } = await operations.call('packs.list', { sort: 'name', limit: 200 });
      return rows.map((row) => [row.name, row.status]);
    },
    close(): void {
      operations.stop();
      closeCatalogue(opened.driver);
    },
  };
}
