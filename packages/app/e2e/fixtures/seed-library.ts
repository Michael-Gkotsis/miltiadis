/**
 * Writes a folder into the library of a profile that the application has made, as "Add library
 * folder…" would: `node seed-library.ts <user-data folder> <folder>`.
 *
 * @remarks
 * Owns: that one write, made with the application's own database driver and library repository.
 * Does not own: what is done with the profile; `pnpm tools offline` starts the release on it.
 * Runs in: Node 24 and 26, as its own process, while no application holds the profile.
 *
 * A release takes no automation that could choose a folder in main's dialog, and `node:sqlite` has
 * one door (DB-12), which is why this is here and not in `tools`.
 */
import { join } from 'node:path';
import { openNodeSqliteDriver } from '../../src/main/storage/node-sqlite-driver.ts';
import { createLibraryRepo } from '../../src/main/storage/repos/library-repo.ts';

const [userData, folder] = process.argv.slice(2);
if (userData === undefined || folder === undefined) {
  throw new Error('seed-library <user-data folder> <folder>');
}
const driver = openNodeSqliteDriver(join(userData, 'catalogue', 'catalogue.db'));
try {
  createLibraryRepo(driver, { validateRows: true }).addRoot('library', folder, Date.now());
} finally {
  driver.close();
}
