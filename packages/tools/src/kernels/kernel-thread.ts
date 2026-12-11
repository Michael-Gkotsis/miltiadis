/**
 * Entry file of a Node worker thread that attaches the kernels to a shared spike memory: used by
 * the eight-thread attach test and by spike S-08 (M0 plan 4.4, 10.1, 10.4; R4 WASM-13).
 *
 * @remarks
 * Owns: one thread's run: report ready, wait at the shared gate, attach (`instantiateKernels`),
 * optionally run the self-test, then `rounds` calls of `tk_stack_probe`, checking `lastError` and the
 * canary after every call, and post one `KernelThreadResult`.
 * Does not own: the attach and the self-test (`@miltiadis/terrain/kernels`); starting the threads and
 * judging the results (`kernel-threads.ts`).
 * Runs in: a Node worker thread (Node 24 and 26), started from a `.ts` file by Node's type stripping.
 *
 * With `privateStack: false` (the S-08 control run) the thread puts `__stack_pointer` back to the
 * module's default after attaching, so every thread runs on the one default stack at the bottom of
 * the memory: the fault that private stacks prevent.
 */
import { parentPort, workerData } from 'node:worker_threads';
import {
  SPIKE_LAYOUT,
  STATUS,
  canaryIntact,
  instantiateKernels,
  runSelfTest,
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

let defaultStack = 0;
if (!job.privateStack) {
  const probe = new WebAssembly.Instance(job.module as WebAssembly.Module, {
    env: { memory: job.memory },
  });
  defaultStack = (probe.exports['__stack_pointer'] as { value: number }).value;
}
const attached = instantiateKernels(job.module, job.memory);
if (!attached.ok) {
  post({ attachError: attached.error.code });
} else {
  const k = attached.value;
  const selfTestOk = job.selfTest ? runSelfTest(k).ok : null;
  if (!job.privateStack) k.exports.__stack_pointer.value = defaultStack;
  const lastError = new Uint32Array(k.memory.buffer, k.ctx + SPIKE_LAYOUT.ctx.lastError, 1);
  let mismatches = 0;
  let canary = true;
  let statusOk = true;
  let trapped = false;
  const started = performance.now();
  try {
    for (let round = 0; round < job.rounds; round += 1) {
      mismatches += k.exports.tk_stack_probe(k.ctx, job.depth, (job.seed ^ round) >>> 0) >>> 0;
      statusOk &&= lastError[0] === STATUS.ok;
      canary &&= canaryIntact(k);
    }
  } catch {
    trapped = true;
  }
  post({
    workerIndex: k.workerIndex,
    selfTestOk,
    mismatches,
    canaryIntact: canary,
    statusOk,
    trapped,
    ms: Math.round(performance.now() - started),
  });
}
