/**
 * The database thread: it owns the single read-write connection to the catalogue (DB-14).
 *
 * @remarks
 * Owns: opening the database as the thread starts and answering main's named operations.
 * Does not own: the opening sequence (`open.ts`), the message shapes (`client.ts`) or parsing a
 * setting's value, which main does (M0 plan 2.7).
 * Runs in: a `worker_threads` thread of Electron main. No Electron imports.
 *
 * THREAD: the connection lives and dies here; nothing else in the application opens the file.
 *
 * The wall clock comes from main in `workerData` and with each write. This file hands the opening
 * sequence a counting clock, and times that sequence with it.
 */
import { parentPort, workerData } from 'node:worker_threads';
import type { DbReply, DbRequest, MetaInfo } from './client.ts';
import { closeCatalogue, openCatalogue, type OpenOptions } from './open.ts';
import { createSqlSettingsRows } from './repos/settings-repo.ts';

/** What main starts the thread with. */
export type ThreadData = Omit<OpenOptions, 'elapsedMs'>;

// SAFETY: only main starts this thread, with a `ThreadData`.
const data = workerData as ThreadData;
const started = performance.now();
const catalogue = openCatalogue({ ...data, elapsedMs: () => performance.now() });
const openMs = performance.now() - started;
const rows = catalogue.ok
  ? createSqlSettingsRows(catalogue.driver, {
      validateRows: import.meta.env.MODE !== 'production',
    })
  : undefined;

async function serve(request: DbRequest): Promise<DbReply> {
  const { id } = request;
  if (!catalogue.ok || rows === undefined) {
    return { id, ok: false, code: catalogue.ok ? 'storage.unavailable' : catalogue.code };
  }
  try {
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
