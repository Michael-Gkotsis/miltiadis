// @path packages/app/src/main/storage/settings-repo.ts
// Fixture of local/sql-constant-text (DB-51): SQL text is constant; exec has two homes.
import { migrationText } from './sql.ts';
const SELECT_ONE = 'SELECT 1';
const settingGet = defineQuery({ sql: 'SELECT value FROM setting WHERE key = ?' });
const pattern = /a/;
db.prepare('SELECT 1');
db.prepare(`SELECT 1`);
db.prepare(SELECT_ONE);
db.prepare(migrationText);
db.prepare(settingGet.sql);
pattern.exec('a');
/a/.exec('a');
// @fails local/sql-constant-text text
db.prepare(`SELECT ${column} FROM t`);
// @fails local/sql-constant-text text
db.prepare('SELECT * FROM t WHERE x = ' + value);
// @fails local/sql-constant-text text
db.prepare(sqlFromSomewhere());
// @fails local/sql-constant-text text
export const run = (sql: string) => db.prepare(sql);
let mutable = 'SELECT 1';
// @fails local/sql-constant-text text
db.prepare(mutable);
// @fails local/sql-constant-text text
db.prepare(settingGet);
// @fails local/sql-constant-text execHome
db.exec('PRAGMA user_version = 1');

// @path packages/app/src/main/storage/migrate.ts
import { migrationText } from './sql.ts';
db.exec(migrationText);
db.exec('PRAGMA user_version = 1');
// @fails local/sql-constant-text text
db.exec(`PRAGMA user_version = ${version}`);

// @path packages/app/src/main/storage/open.ts
db.exec('PRAGMA journal_mode = WAL');

// @path packages/app/src/main/storage/node-sqlite-driver.ts
// The driver implements the port and passes text through; its callers are checked.
export const prepare = (sql: string) => db.prepare(sql);
export const exec = (sql: string) => db.exec(sql);

// @path packages/app/src/renderer/shared/lib/other.ts
// The rule guards app main only.
export const a = thing.prepare(somethingElse);
export const b = thing.exec(somethingElse);
