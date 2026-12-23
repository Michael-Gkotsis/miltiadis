/**
 * Entry file of a Node worker thread that attaches the kernels to a shared spike memory: used by
 * the eight-thread attach test and by spike S-08 (M0 plan 4.4, 10.1, 10.4; R4 WASM-13).
 *
 * @remarks
 * Owns: one thread's run: report ready, wait at the shared gate, attach (`instantiateKernels`),
 * optionally run the self-test, then the stack stress, and post one `KernelThreadResult` with the
 * time of the attach.
 * Does not own: the attach, the self-test and the stress (`@miltiadis/terrain/kernels`); starting the threads and
 * judging the results (`kernel-threads.ts`).
 * Runs in: a Node worker thread (Node 24 and 26), started from a `.ts` file by Node's type stripping.
 *
 * With `privateStack: false` (the S-08 control run) every thread runs on the module's one default stack
 * at the bottom of the memory: the fault that private stacks prevent.
 */
import { parentPort, workerData } from 'node:worker_threads';
import {
  defaultStackPointer,
  instantiateKernels,
  runSelfTest,
  stressStack,
  type WasmMemory,
  type WasmModule,
} from '@miltiadis/terrain/kernels';
import type { KernelThreadJob, KernelThreadResult } from './kernel-threads.ts';

const job = workerData as KernelThreadJob & { module: WasmModule; memory: WasmMemory };

/** Sends the result to the starting thread. */
const post = (value: KernelThreadResult | 'ready'): void => {
  parentPort?.postMessage(value);
};

post('ready');
// THREAD: every thread starts its kernel calls when the starting thread opens the gate, so the calls
// of all threads overlap.
Atomics.wait(new Int32Array(job.gate), 0, 0);

const attachStarted = performance.now();
const attached = instantiateKernels(job.module, job.memory);
if (!attached.ok) {
  post({ attachError: attached.error.code });
} else {
  const k = attached.value;
  const selfTestOk = job.selfTest ? runSelfTest(k).ok : null;
  const attachMs = performance.now() - attachStarted;
  const { rounds, depth, seed } = job;
  const shared = job.privateStack
    ? {}
    : { sharedStackPointer: defaultStackPointer(job.module, job.memory) };
  const started = performance.now();
  const stress = stressStack(k, { rounds, depth, seed, ...shared });
  const ms = Math.round(performance.now() - started);
  post({ workerIndex: k.workerIndex, selfTestOk, attachMs, ...stress, ms });
}
