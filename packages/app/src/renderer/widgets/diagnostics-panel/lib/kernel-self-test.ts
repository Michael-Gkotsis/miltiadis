/**
 * The self-test of the shipped kernel module, for the dialog's "Kernels" row (M0 plan 4.4, 8).
 *
 * @remarks
 * Owns: compiling the module in the window and having a probe worker attach it to a new memory.
 * Does not own: the self-test itself (`@miltiadis/terrain/kernels`, run by the worker's attach).
 * Runs in: Electron renderer. The memory lives only as long as the worker.
 */
import { ask, withProbeWorker, type OnFault } from './probe-worker.ts';

/** Whether the module passed its known answers; rejects when it could not be loaded or attached. */
export async function kernelSelfTest(onFault: OnFault): Promise<boolean> {
  const module = await WebAssembly.compileStreaming(
    fetch(new URL('/kernels.wasm', location.origin)),
  );
  return withProbeWorker(onFault, async (worker) => {
    // The window runs no engine code, so the worker makes the memory too.
    const { memory } = await ask(worker, { kind: 'create-memory' });
    const { selfTest } = await ask(worker, { kind: 'attach', module, memory });
    return selfTest.ok;
  });
}
