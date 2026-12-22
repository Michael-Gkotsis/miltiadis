/**
 * Spike S-02: one `WebAssembly.Memory` shared by the window and two workers (M0 plan 10.4).
 *
 * @remarks
 * Owns: the S-02 criterion: the memory is posted to two workers, the `Atomics.add` of both sums
 * exactly, and `Atomics.wait` works in a worker.
 * Does not own: the fallback (a plain `SharedArrayBuffer` with one copy into each instance's memory),
 * which the plan applies only if this fails.
 * Runs in: Electron renderer (sandboxed).
 */
import { startWorker } from '../shared/worker-client/index.ts';
import { ADDS_PER_WORKER, COUNTER, GATE, READY } from './s02-layout.ts';
import workerUrl from './s02.worker.ts?worker&url';
import { publishError, publishResult } from './spike-result.ts';

interface WorkerReport {
  readonly shared: boolean;
  readonly waited: 'ok' | 'not-equal' | 'timed-out';
}

const WORKERS = 2;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

function run(memory: WebAssembly.Memory): { worker: Worker; report: Promise<WorkerReport> } {
  const worker = startWorker(workerUrl);
  const report = new Promise<WorkerReport>((resolve, reject) => {
    worker.onmessage = (event: MessageEvent<WorkerReport>): void => {
      resolve(event.data);
    };
    worker.onerror = (event: ErrorEvent): void => {
      reject(new Error(`worker error: ${event.message}`));
    };
    setTimeout(() => {
      reject(new Error('a worker did not answer within 30 s'));
    }, 30_000);
  });
  worker.postMessage(memory);
  return { worker, report };
}

try {
  const memory = new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true });
  const words = new Int32Array(memory.buffer);
  const workers = Array.from({ length: WORKERS }, () => run(memory));
  const deadline = performance.now() + 10_000;
  while (Atomics.load(words, READY) < WORKERS && performance.now() < deadline) await sleep(5);
  // A notify wakes only those already waiting, so it is repeated until both have been woken.
  let woken = 0;
  while (woken < WORKERS && performance.now() < deadline) {
    woken += Atomics.notify(words, GATE);
    await sleep(5);
  }
  const reports = await Promise.all(workers.map((w) => w.report));
  for (const { worker } of workers) worker.terminate();
  const sum = Atomics.load(words, COUNTER);
  const sharedInWorkers = reports.every((r) => r.shared);
  const waits = reports.map((r) => r.waited).join(',');
  const pass =
    sum === WORKERS * ADDS_PER_WORKER && sharedInWorkers && reports.every((r) => r.waited === 'ok');
  publishResult({
    outcome: pass ? 'pass' : 'fail',
    measured: {
      workers: WORKERS,
      addsPerWorker: ADDS_PER_WORKER,
      sumSeenByWindow: sum,
      sharedInWindow: memory.buffer instanceof SharedArrayBuffer,
      sharedInWorkers,
      workersWoken: woken,
      waitResults: waits,
    },
    note: pass
      ? 'one shared WebAssembly.Memory in window and two workers; adds sum exactly, wait and notify work; no fallback needed'
      : 'failed: apply the S-02 fallback (a plain SharedArrayBuffer and one copy per instance) with the owner',
  });
} catch (error) {
  publishError(error);
}
