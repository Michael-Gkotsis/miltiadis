/**
 * Spike S-12: runs DB-13 in main, a database thread, the utility process and a thread inside it
 * (M0 plan 10.4).
 *
 * @remarks
 * Owns: the order of the spike: the writer that is killed, the four hosts, the product's own database
 * thread, and the record.
 * Does not own: the checks (`s12-probe.ts`) or the report file (`@miltiadis/tools`).
 * Runs in: Electron main, in a build made with `--mode spike` only.
 *
 * The launcher runs it in a packaged spike build with the release fuses, so the four hosts and their
 * code lie inside the ASAR archive.
 */
import { randomUUID } from 'node:crypto';
import { cpSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { app, utilityProcess } from 'electron';
import { createStorageClient, type StorageReport } from '../storage/client.ts';
import createStorageThread from '../storage/worker.ts?nodeWorker';
import type { PageResult } from './run-spike.ts';
import { runProbe, type ProbeRecord } from './s12-probe.ts';
import { askThread, countInThread, type SpikeTask } from './s12-thread.ts';

/** Starts a utility process on `entry`, gives it `task` and resolves with its one answer. */
function askUtility(entry: string, task: SpikeTask): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const child = utilityProcess.fork(entry);
    child.once('message', (answer: unknown) => {
      resolve(answer);
      child.kill();
    });
    child.once('exit', (code) => {
      reject(new Error(`spike.utility exited ${String(code)}`));
    });
    child.postMessage(task);
  });
}

/** Starts the writer, waits until it is inside its transaction and kills it; returns the log size. */
function killWriter(entry: string, folder: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = utilityProcess.fork(entry);
    let walBytes: unknown;
    child.once('message', (answer: unknown) => {
      walBytes = answer;
      // No handler runs on SIGKILL: nothing commits and nothing closes.
      if (child.pid !== undefined) process.kill(child.pid, 'SIGKILL');
    });
    child.once('exit', () => {
      if (typeof walBytes === 'number') resolve(walBytes);
      else reject(new Error(`spike.writer: ${JSON.stringify(walBytes)}`));
    });
    child.postMessage({ role: 'write', folder } satisfies SpikeTask);
  });
}

/** How the product's own database thread opens a new catalogue. */
async function productThread(folder: string): Promise<ProbeRecord> {
  const reports: StorageReport[] = [];
  const client = createStorageClient(
    createStorageThread({
      workerData: {
        folder,
        nowMs: Date.now(),
        appVersion: app.getVersion(),
        freshInstallId: randomUUID(),
      },
    }),
    { report: (entry) => reports.push(entry) },
  );
  await client.rows.read('ui.locale');
  await client.close(3000);
  const opened = reports.find((entry) => entry.event === 'storage.opened');
  return opened?.event === 'storage.opened' && opened.ok
    ? { ok: true, openMs: opened.ms }
    : { ok: false, openMs: -1 };
}

/** Runs the spike; `entry` is the built `s12-entry.js`. */
export async function runS12(entry: string): Promise<PageResult> {
  const root = join(app.getPath('userData'), 'spike-s12');
  rmSync(root, { recursive: true, force: true });
  const written = join(root, 'killed', 'written');
  const walBytes = await killWriter(entry, written);

  const HOSTS = ['main', 'thread', 'utility', 'utilityThread'] as const;
  // Each host recovers its own copy of the database, its log and its index as the kill left them.
  const task = (host: (typeof HOSTS)[number]) => {
    const killed = join(root, 'killed', host);
    cpSync(written, killed, { recursive: true });
    return { entry, base: join(root, host), killed };
  };
  const run: Readonly<Record<(typeof HOSTS)[number], () => Promise<unknown>>> = {
    main: () => runProbe({ ...task('main'), countElsewhere: countInThread(entry) }),
    thread: () => askThread(entry, { ...task('thread'), role: 'probe' }),
    utility: () => askUtility(entry, { ...task('utility'), role: 'probe' }),
    utilityThread: () => askUtility(entry, { ...task('utilityThread'), role: 'probe-in-thread' }),
  };

  const measured: Record<string, number | boolean | string> = { walBytesAtKill: walBytes };
  const failed: string[] = [];
  const record = async (host: string, result: () => Promise<unknown>): Promise<void> => {
    let values: ProbeRecord;
    try {
      values = (await result()) as ProbeRecord;
    } catch (error) {
      values = { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
    for (const [name, value] of Object.entries(values)) measured[`${host}.${name}`] = value;
    if (values['ok'] !== true) failed.push(host);
  };
  for (const host of HOSTS) await record(host, run[host]);
  await record('databaseThread', () => productThread(join(root, 'product')));
  rmSync(root, { recursive: true, force: true });

  return {
    outcome: failed.length === 0 && walBytes > 0 ? 'pass' : 'fail',
    measured,
    note:
      failed.length === 0
        ? 'the six points of DB-13 in all four hosts, on the built app'
        : `failed in: ${failed.join(', ')}`,
  };
}
