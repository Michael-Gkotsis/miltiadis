/**
 * Spike S-12: the tasks of its threads and processes, and asking a thread for one.
 *
 * @remarks
 * Owns: `SpikeTask` and starting a thread on the spike's entry.
 * Does not own: what a task does (`s12-entry.ts`).
 * Runs in: Electron main and the spike's threads and processes, in a `--mode spike` build only.
 */
import { Worker } from 'node:worker_threads';

/** What a thread or process is asked to do. */
export type SpikeTask =
  | {
      readonly role: 'probe' | 'probe-in-thread';
      readonly entry: string;
      readonly base: string;
      readonly killed: string;
    }
  | { readonly role: 'read'; readonly file: string }
  | { readonly role: 'write'; readonly folder: string };

/** Starts a thread on `entry`, gives it `task` and resolves with its one answer. */
export function askThread(entry: string, task: SpikeTask): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const thread = new Worker(entry);
    thread.once('message', (answer) => {
      resolve(answer);
      void thread.terminate();
    });
    thread.once('error', reject);
    thread.postMessage(task);
  });
}

/** Counts the settings of `file` from a second thread. */
export const countInThread = (entry: string) => async (file: string) =>
  (await askThread(entry, { role: 'read', file })) as number;
