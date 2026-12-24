/**
 * Starts Node worker threads that attach the kernels to one shared spike memory and collects what
 * each reports (M0 plan 4.4, 10.1, 10.4).
 *
 * @remarks
 * Owns: `runThreads`: one gate, `n` threads of one worker file, one result per thread; `runKernelThreads`,
 * the same with `kernel-thread.ts`.
 * Does not own: the thread's work (`kernel-thread.ts`); what a caller concludes (the attach test,
 * spike S-08 in `src/spikes/s08.ts`).
 * Runs in: Node 24 and 26 only.
 */
import { Worker } from 'node:worker_threads';
import type { StackStressResult, WasmMemory, WasmModule } from '@miltiadis/terrain/kernels';

/** What each thread does after it attaches. */
export interface KernelThreadJob {
  /** A one-word `SharedArrayBuffer`; threads wait on word 0 until it is non-zero. */
  readonly gate: SharedArrayBuffer;
  /** Run the self-test after attaching. */
  readonly selfTest: boolean;
  /** Keep the private stack that the attach set (true), or go back to the module's default (false). */
  readonly privateStack: boolean;
  /** Calls of `tk_stack_probe`, and its depth and seed (the seed is XORed with the round). */
  readonly rounds: number;
  readonly depth: number;
  readonly seed: number;
}

/** What one thread reports. */
export type KernelThreadResult =
  | { readonly attachError: string }
  | (StackStressResult & {
      readonly workerIndex: number;
      /** The self-test's verdict, or null when it was not asked for. */
      readonly selfTestOk: boolean | null;
      /** Milliseconds from the instantiation to the end of the self-test (M0 plan 4.4). */
      readonly attachMs: number;
      /** How long the stress took. */
      readonly ms: number;
    });

/**
 * Starts `threads` threads of the worker file `entry` with `data` and a gate, opens the gate when each has
 * posted `'ready'`, and returns the one result that each then posts, in thread order.
 */
export async function runThreads<Out>(
  entry: URL,
  threads: number,
  data: Readonly<Record<string, unknown>>,
): Promise<Out[]> {
  const gate = new SharedArrayBuffer(4);
  let ready = 0;
  const open = (): void => {
    Atomics.store(new Int32Array(gate), 0, 1);
    Atomics.notify(new Int32Array(gate), 0);
  };
  const results = Array.from(
    { length: threads },
    () =>
      new Promise<Out>((resolve, reject) => {
        const worker = new Worker(entry, { workerData: { ...data, gate } });
        worker.on('message', (value) => {
          if (value === 'ready') {
            ready += 1;
            if (ready === threads) open();
            return;
          }
          resolve(value as Out);
          void worker.terminate();
        });
        worker.on('error', reject);
        worker.on('exit', (code) => {
          reject(new Error(`kernel thread exited with code ${String(code)} before reporting`));
        });
      }),
  );
  return Promise.all(results);
}

/**
 * Starts `threads` threads on `module` and `memory`, opens the gate when all are ready, and
 * returns their results in thread order.
 */
export const runKernelThreads = (
  module: WasmModule,
  memory: WasmMemory,
  threads: number,
  job: Omit<KernelThreadJob, 'gate'>,
): Promise<KernelThreadResult[]> =>
  runThreads(new URL('./kernel-thread.ts', import.meta.url), threads, { ...job, module, memory });
