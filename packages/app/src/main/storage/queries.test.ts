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
