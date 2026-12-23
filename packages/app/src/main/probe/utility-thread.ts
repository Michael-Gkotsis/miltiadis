/**
 * A thread of the probe utility process: attaches the kernels to the shared memory it is given, tests
 * itself and ends (M0 plan 2.4, 4.4; spike S-04).
 *
 * @remarks
 * Owns: one attach, one self-test, the golden digest and one report.
 * Does not own: the memory and the other threads (`utility-entry.ts`).
 * Runs in: a `worker_threads` thread of the probe utility process.
 *
 * THREAD: it writes only the block that the attach gave it. It ends by itself after its report, which
 * is the clean exit that S-04 asks for; an error it does not catch is the thread's `error` event.
 */
import { parentPort, workerData } from 'node:worker_threads';
import { goldenHolds } from '@miltiadis/sim';
import {
  instantiateKernels,
  runSelfTest,
  type WasmMemory,
  type WasmModule,
} from '@miltiadis/terrain/kernels';
import type { ThreadReport } from './utility-messages.ts';

// SAFETY: only `utility-entry.ts` starts this thread, with these two.
const { module, memory } = workerData as { module: WasmModule; memory: WasmMemory };
const attached = instantiateKernels(module, memory);
const report: ThreadReport = attached.ok
  ? {
      ok: true,
      workerIndex: attached.value.workerIndex,
      selfTestOk: runSelfTest(attached.value).ok,
      golden: goldenHolds(attached.value),
    }
  : { ok: false, code: attached.error.code };
parentPort?.postMessage(report);
