/**
 * Spike S-12: the entry of every other thread and process the spike starts.
 *
 * @remarks
 * Owns: the roles: a host that runs the six points, the second reader of point 3, and the writer of
 * point 6 that is killed inside a transaction.
 * Does not own: the checks (`s12-probe.ts`), starting a thread (`s12-thread.ts`) or the order of the
 * spike (`s12-run.ts`). Nothing imports this file: its code runs when it is loaded.
 * Runs in: a `worker_threads` thread or the utility process of a build made with `--mode spike`;
 * the config adds this entry to that build only.
 */
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { parentPort } from 'node:worker_threads';
import { openNodeSqliteDriver } from '../storage/node-sqlite-driver.ts';
import { countRows, insertRow, openSpikeCatalogue, runProbe } from './s12-probe.ts';
import { askThread, countInThread, type SpikeTask } from './s12-thread.ts';

/** Writes until killed: one committed row, then a transaction too large for the page cache. */
function writeAndWait(folder: string): number {
  const { driver } = openSpikeCatalogue(folder);
  insertRow(driver, 'spike.committed', '1');
  driver.prepare('PRAGMA cache_size = 10').run();
  driver.prepare('BEGIN IMMEDIATE').run();
  const filler = JSON.stringify('x'.repeat(2000));
  for (let i = 0; i < 2000; i += 1) insertRow(driver, `spike.${String(i)}`, filler);
  if (countRows(driver) !== 2001) throw new Error('spike.writer');
  setInterval(() => undefined, 1000); // keeps the process alive; it never commits
  return statSync(join(folder, 'catalogue.db-wal')).size;
}

async function perform(task: SpikeTask): Promise<unknown> {
  switch (task.role) {
    case 'probe':
      return runProbe({
        base: task.base,
        killed: task.killed,
        countElsewhere: countInThread(task.entry),
      });
    case 'probe-in-thread':
      return askThread(task.entry, { ...task, role: 'probe' });
    case 'read': {
      const driver = openNodeSqliteDriver(task.file);
      const count = countRows(driver);
      driver.close();
      return count;
    }
    case 'write':
      return writeAndWait(task.folder);
  }
}

const answer = async (task: SpikeTask, reply: (value: unknown) => void): Promise<void> => {
  try {
    reply(await perform(task));
  } catch (error) {
    reply({ ok: false, error: error instanceof Error ? error.message : String(error) });
  }
};

if (parentPort === null) {
  process.parentPort.once('message', (event) => {
    void answer(event.data as SpikeTask, (value) => {
      process.parentPort.postMessage(value);
    });
  });
} else {
  const port = parentPort;
  port.once('message', (task: SpikeTask) => {
    void answer(task, (value) => {
      port.postMessage(value);
    });
  });
}
