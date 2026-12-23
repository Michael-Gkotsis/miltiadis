/**
 * Writes `catalogue.v1.db` beside this file, once:
 * `node packages/app/src/main/storage/fixtures/write-catalogue-v1.mjs`.
 *
 * @remarks
 * Owns: loading `catalogue-v1.ts` through Vite, which takes the migration's SQL text in as the
 * application's build does; plain Node cannot.
 * Does not own: the fixture's content.
 * Runs in: Node 24 and 26. It refuses to overwrite the file, because a released fixture never
 * changes (DB-42).
 */
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const here = (file) => fileURLToPath(new URL(file, import.meta.url));
const { module } = await runnerImport(here('./catalogue-v1.ts'), { configFile: false });
await module.writeCatalogueV1(here('./catalogue.v1.db'));
