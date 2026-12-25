import { readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import { MIGRATIONS, runMigrations } from './migrate.ts';
import { openNodeSqliteDriver } from './node-sqlite-driver.ts';
import {
  insertMeta,
  insertMigration,
  selectMeta,
  selectSchema,
  upsertMeta,
} from './queries/catalogue.ts';
import {
  selectRoots,
  selectRootByPath,
  insertRoot,
  updateRootScan,
  deleteRoot,
  upsertProblem,
  selectProblem,
  deleteProblem,
  selectProblemPlaces,
  selectProblems,
  countProblems,
  touchRecent,
  selectRecentPacks,
} from './queries/library.ts';
import {
  selectRootRows,
  insertRootRow,
  selectRecentRows,
  insertRecentRow,
  selectPinRows,
  insertPinRow,
} from './queries/local.ts';
import {
  selectPacksByName,
  selectPacksByRecent,
  selectPack,
  selectPacksByUid,
  selectPacksMeeting,
  selectLayers,
  selectSources,
  selectPackPlace,
  selectItemAt,
  selectItemsOfRoot,
  upsertItem,
  updateItemStatus,
  deleteItem,
  deletePackRows,
  insertPackRow,
  insertLayerRow,
  deleteSearch,
  insertSearch,
} from './queries/packs.ts';
import { selectSetting, upsertSetting } from './queries/settings.ts';

/**
 * Every declared query against a fresh database (DB-44). The lint rule for constant SQL asks for
 * each statement to be prepared by name, so they are listed here and the list is checked for gaps.
 */
test(
  'every declared query prepares on a fresh database and returns the columns its row schema names',
  { tags: ['format'] },
  async () => {
    const driver = openNodeSqliteDriver(':memory:');
    runMigrations(driver, MIGRATIONS, { appVersion: '0.0.0', nowMs: 1, elapsedMs: () => 0 });
    const prepared = [
      [selectSetting, driver.prepare(selectSetting.sql)],
      [upsertSetting, driver.prepare(upsertSetting.sql)],
      [selectMeta, driver.prepare(selectMeta.sql)],
      [upsertMeta, driver.prepare(upsertMeta.sql)],
      [insertMeta, driver.prepare(insertMeta.sql)],
      [insertMigration, driver.prepare(insertMigration.sql)],
      [selectSchema, driver.prepare(selectSchema.sql)],
      [selectRoots, driver.prepare(selectRoots.sql)],
      [selectRootByPath, driver.prepare(selectRootByPath.sql)],
      [insertRoot, driver.prepare(insertRoot.sql)],
      [updateRootScan, driver.prepare(updateRootScan.sql)],
      [deleteRoot, driver.prepare(deleteRoot.sql)],
      [upsertProblem, driver.prepare(upsertProblem.sql)],
      [selectProblem, driver.prepare(selectProblem.sql)],
      [deleteProblem, driver.prepare(deleteProblem.sql)],
      [selectProblemPlaces, driver.prepare(selectProblemPlaces.sql)],
      [selectProblems, driver.prepare(selectProblems.sql)],
      [countProblems, driver.prepare(countProblems.sql)],
      [touchRecent, driver.prepare(touchRecent.sql)],
      [selectRecentPacks, driver.prepare(selectRecentPacks.sql)],
      [selectRootRows, driver.prepare(selectRootRows.sql)],
      [insertRootRow, driver.prepare(insertRootRow.sql)],
      [selectRecentRows, driver.prepare(selectRecentRows.sql)],
      [insertRecentRow, driver.prepare(insertRecentRow.sql)],
      [selectPinRows, driver.prepare(selectPinRows.sql)],
      [insertPinRow, driver.prepare(insertPinRow.sql)],
      [selectPacksByName, driver.prepare(selectPacksByName.sql)],
      [selectPacksByRecent, driver.prepare(selectPacksByRecent.sql)],
      [selectPack, driver.prepare(selectPack.sql)],
      [selectPacksByUid, driver.prepare(selectPacksByUid.sql)],
      [selectPacksMeeting, driver.prepare(selectPacksMeeting.sql)],
      [selectLayers, driver.prepare(selectLayers.sql)],
      [selectSources, driver.prepare(selectSources.sql)],
      [selectPackPlace, driver.prepare(selectPackPlace.sql)],
      [selectItemAt, driver.prepare(selectItemAt.sql)],
      [selectItemsOfRoot, driver.prepare(selectItemsOfRoot.sql)],
      [upsertItem, driver.prepare(upsertItem.sql)],
      [updateItemStatus, driver.prepare(updateItemStatus.sql)],
      [deleteItem, driver.prepare(deleteItem.sql)],
      [deletePackRows, driver.prepare(deletePackRows.sql)],
      [insertPackRow, driver.prepare(insertPackRow.sql)],
      [insertLayerRow, driver.prepare(insertLayerRow.sql)],
      [deleteSearch, driver.prepare(deleteSearch.sql)],
      [insertSearch, driver.prepare(insertSearch.sql)],
    ] as const;

    const declared: unknown[] = [];
    for (const file of readdirSync(new URL('./queries/', import.meta.url))) {
      if (file === 'define-query.ts') continue;
      const module = (await import(`./queries/${file.slice(0, -3)}.ts`)) as Record<string, unknown>;
      declared.push(...Object.values(module));
    }
    expect(new Set(prepared.map(([query]) => query))).toEqual(new Set(declared));

    for (const [query, statement] of prepared) {
      const columns = statement.columns().map((column) => column.name);
      expect(columns, query.sql).toEqual(Object.keys(query.row.shape));
    }
    driver.close();
  },
);
