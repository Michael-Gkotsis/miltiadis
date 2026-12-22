/**
 * Probe workers attached to one shared memory, for S-08 and S-09.
 *
 * @remarks
 * Owns: the streamed compile of `app://bundle/kernels.wasm` in the window, and handing the module and
 * one new shared memory to several workers.
 * Does not own: the attach and the self-test (the probe worker).
 * Runs in: Electron renderer, in a `--mode spike` build only.
 */
import { askProbeWorker, startProbeWorker, type ProbeWorker } from './probe-client.ts';

/** Compiles the kernel module as it streams in; the policy must allow it. */
export function compileModule(): Promise<WebAssembly.Module> {
  return WebAssembly.compileStreaming(fetch(new URL('/kernels.wasm', location.origin)));
}

/** A worker and its place in the memory. */
export interface AttachedWorker {
  readonly worker: ProbeWorker;
  readonly workerIndex: number;
}

/** Starts `count` workers that attach at the same time to one new memory. */
export async function attachProbeWorkers(
  module: WebAssembly.Module,
  count: number,
): Promise<{ workers: AttachedWorker[]; selfTestsOk: boolean; slowestSelfTestMs: number }> {
  // The window runs no engine code, so a worker of its own makes the memory.
  const maker = startProbeWorker();
  const { memory } = await askProbeWorker(maker, { kind: 'create-memory' });
  maker.close();
  const attached = await Promise.all(
    Array.from({ length: count }, async () => {
      const worker = startProbeWorker();
      const reply = await askProbeWorker(worker, { kind: 'attach', module, memory });
      return { worker, reply };
    }),
  );
  return {
    workers: attached.map(({ worker, reply }) => ({ worker, workerIndex: reply.workerIndex })),
    selfTestsOk: attached.every(({ reply }) => reply.selfTest.ok),
    slowestSelfTestMs: Math.max(...attached.map(({ reply }) => reply.selfTest.ms)),
  };
}
