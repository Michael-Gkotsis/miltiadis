import { checkSettingsContract } from '@miltiadis/domain/testing';
import { expect, test } from 'vitest';
import { MIGRATIONS, runMigrations } from '../migrate.ts';
import { openNodeSqliteDriver } from '../node-sqlite-driver.ts';
import { createSettings, createSqlSettingsRows } from './settings-repo.ts';

test(
  'the SQL adapter meets the Settings port contract, and a stored value that breaks its schema reads as the default',
  { tags: ['format'] },
  async () => {
    const driver = openNodeSqliteDriver(':memory:');
    runMigrations(driver, MIGRATIONS, { appVersion: '0.0.0', nowMs: 1, elapsedMs: () => 0 });
    const invalid: string[] = [];
    const settings = createSettings(createSqlSettingsRows(driver, { validateRows: true }), {
      now: () => 5,
      reportInvalid: (key) => invalid.push(key),
    });
    expect(await checkSettingsContract(settings)).toEqual([]);
    expect(invalid).toEqual([]);

    driver.prepare(`UPDATE setting SET value = '"fr"' WHERE key = 'ui.locale'`).run();
    expect(await settings.get('ui.locale')).toEqual({ ok: true, value: 'en' });
    expect(invalid).toEqual(['ui.locale']);
    driver.close();
  },
);
