/**
 * The database thread: it owns the single read-write connection to the catalogue (DB-14).
 *
 * @remarks
 * Owns: opening the database as the thread starts, answering main's named operations, passing on
 * what the scan reports and backing the database up.
 * Does not own: the opening sequence (`open.ts`), the message shapes (`client.ts`), the catalogue
 * operations (`operations.ts`) or parsing a setting's value, which main does (M0 plan 2.7).
 * Runs in: a `worker_threads` thread of Electron main. No Electron imports.
 *
 * THREAD: the connection lives and dies here; nothing else in the application opens the file. The
 * scan and its digests give way between two files and between two pieces of a file, so a query is
 * answered while they run.
 *
 * The wall clock comes from main in `workerData` and with each write. This file hands the opening
 * sequence a counting clock, and times that sequence with it.
 */
import { parentPort, workerData } from 'node:worker_threads';
import type { DbNotice, DbReply, DbRequest, MetaInfo } from './client.ts';
import { backUpCatalogue, closeCatalogue, openCatalogue, type OpenOptions } from './open.ts';
import { createCatalogueOperations } from './operations.ts';
import { createSqlSettingsRows } from './repos/settings-repo.ts';

/** What main starts the thread with. */
export type ThreadData = Omit<OpenOptions, 'elapsedMs'>;

// SAFETY: only main starts this thread, with a `ThreadData`.
const data = workerData as ThreadData;
const started = performance.now();
const catalogue = openCatalogue({ ...data, elapsedMs: () => performance.now() });
const openMs = performance.now() - started;
const validateRows = import.meta.env.MODE !== 'production';
const rows = catalogue.ok ? createSqlSettingsRows(catalogue.driver, { validateRows }) : undefined;

const notify = (notice: DbNotice): void => {
  parentPort?.postMessage(notice);
};

/** Renews the backup; a full disk must not fail the change that was just made. */
function backUp(): void {
  if (!catalogue.ok) return;
  try {
    backUpCatalogue(catalogue.driver, data.folder);
  } catch {
    // the backup of before stays
  }
}

const operations = catalogue.ok
  ? createCatalogueOperations(catalogue.driver, {
      validateRows,
      report: (entry) => {
        notify({ notice: 'report', entry });
      },
      changed: () => {
        notify({ notice: 'changed' });
      },
      localChanged: backUp,
    })
  : undefined;

async function serve(request: DbRequest): Promise<DbReply> {
  const { id } = request;
  if (!catalogue.ok || rows === undefined || operations === undefined) {
    return { id, ok: false, code: catalogue.ok ? 'storage.unavailable' : catalogue.code };
  }
  try {
    // A catalogue operation is the one kind of request that brings its arguments beside its name.
    if ('args' in request) {
      return { id, ok: true, value: await operations.call(request.op, request.args) };
    }
    switch (request.op) {
      case 'settings.get':
        return { id, ok: true, value: (await rows.read(request.key)) ?? null };
      case 'settings.set':
        await rows.write(request.key, request.json, request.nowMs);
        return { id, ok: true, value: null };
      case 'meta.info': {
        const { state, version, events } = catalogue;
        const info: MetaInfo = { state, version, events, openMs: Math.round(openMs) };
        return { id, ok: true, value: info };
      }
      case 'close':
        operations.stop();
        backUp();
        closeCatalogue(catalogue.driver);
        return { id, ok: true, value: null };
    }
  } catch {
    // The code only: an SQLite message can quote a value or a path.
    return { id, ok: false, code: 'storage.failed' };
  }
}

parentPort?.on('message', (request: DbRequest) => {
  void serve(request).then((reply) => {
    parentPort?.postMessage(reply);
  });
});
