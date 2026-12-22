/**
 * The content of the frozen fixture `catalogue.v1.db`: a version-1 catalogue as M0 leaves it (M0 plan
 * 10.7; DB-42).
 *
 * @remarks
 * Owns: the fixed times, the fixed install id and the settings rows of the fixture.
 * Does not own: the schema, which the product's own opening sequence makes, or comparing a migrated
 * fixture with a fresh install (from M1).
 * Runs in: Node, through `write-catalogue-v1.mjs`, once per release. The committed file is never
 * written again.
 */
import { copyFileSync, mkdtempSync, rmSync, constants } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { closeCatalogue, openCatalogue } from '../open.ts';
import { createSqlSettingsRows } from '../repos/settings-repo.ts';

/** 2026-12-22T00:00:00Z. */
const WRITTEN_AT_MS = 1_797_897_600_000;

/** Writes the fixture to `target`; it refuses to overwrite a file. */
export async function writeCatalogueV1(target: string): Promise<void> {
  const folder = mkdtempSync(join(tmpdir(), 'miltiadis-fixture-'));
  try {
    const opened = openCatalogue({
      folder,
      nowMs: WRITTEN_AT_MS,
      appVersion: '0.0.0',
      freshInstallId: '00000000-0000-4000-8000-000000000001',
      elapsedMs: () => 0,
    });
    if (!opened.ok) throw new Error(opened.code);
    const rows = createSqlSettingsRows(opened.driver, { validateRows: true });
    await rows.write('ui.locale', '"el"', WRITTEN_AT_MS);
    await rows.write('dev.overlay.visible', 'true', WRITTEN_AT_MS);
    await rows.write(
      'window.bounds',
      '{"x":10,"y":20,"width":1280,"height":720,"maximised":false}',
      WRITTEN_AT_MS,
    );
    closeCatalogue(opened.driver);
    copyFileSync(join(folder, 'catalogue.db'), target, constants.COPYFILE_EXCL);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
