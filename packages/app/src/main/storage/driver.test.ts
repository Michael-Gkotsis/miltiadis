import { join } from 'node:path';
import { expect, test } from 'vitest';
import type { SqlDriver } from './driver.ts';
import { openNodeSqliteDriver } from './node-sqlite-driver.ts';
import { temporaryCatalogue } from './temp-folder.ts';

/** The contract of `SqlDriver` (DB-12), which a second binding would have to meet too (DB-11). */
async function checkDriverContract(driver: SqlDriver, backup: string): Promise<void> {
  driver.prepare('CREATE TABLE t (id INTEGER PRIMARY KEY, n INTEGER, b BLOB)').run();
  const insert = driver.prepare('INSERT INTO t (n, b) VALUES (?, ?)');
  expect(insert.run(7, Uint8Array.of(1, 2))).toEqual({ changes: 1, lastInsertRowid: 1 });
  expect(driver.prepare('INSERT INTO t (n, b) VALUES (?, ?)')).toBe(insert);

  const select = driver.prepare('SELECT n, b FROM t WHERE id = ?');
  expect(select.get(1)).toEqual({ n: 7, b: Uint8Array.of(1, 2) });
  expect(select.get(2)).toBeUndefined();
  expect(select.columns().map((c) => [c.name, c.table])).toEqual([
    ['n', 't'],
    ['b', 't'],
  ]);
  expect(driver.prepare('SELECT n FROM t', { bigInts: true }).all()).toEqual([{ n: 7n }]);
  expect(driver.prepare('SELECT n FROM t').all()).toEqual([{ n: 7 }]);

  expect(
    driver.transaction(() => {
      insert.run(8, null);
      return 'kept';
    }),
  ).toBe('kept');
  expect(() =>
    driver.transaction(() => {
      insert.run(9, null);
      throw new Error('stop');
    }),
  ).toThrow('stop');
  const all = driver.prepare('SELECT n FROM t ORDER BY id');
  expect(all.all()).toEqual([{ n: 7 }, { n: 8 }]);

  // Untrusted text reaches a statement as a bound value only, and the hardening is on (DB-52).
  expect(() => driver.prepare("ATTACH DATABASE ':memory:' AS other").run()).toThrow();
  expect(() => driver.prepare('SELECT "no such column" FROM t').all()).toThrow();

  await driver.backupTo(backup);
  driver.close();
  const copy = openNodeSqliteDriver(backup);
  expect(copy.prepare('SELECT n FROM t ORDER BY id').all()).toEqual([{ n: 7 }, { n: 8 }]);
  copy.close();
}

test('the node:sqlite driver meets the SqlDriver contract', { tags: ['format'] }, async () => {
  const { folder, remove } = temporaryCatalogue();
  try {
    await checkDriverContract(openNodeSqliteDriver(':memory:'), join(`${folder}.backup`));
  } finally {
    remove();
  }
});
