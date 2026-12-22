/**
 * Spike S-09: loading the kernel module in the renderer (M0 plan 10.4; R4 WASM-16).
 *
 * @remarks
 * Owns: the criterion: `compileStreaming` through `app://` succeeds under the policy, and the module
 * posted to Web Workers instantiates there; with it, the golden digest in an Electron worker
 * (plan 10.3).
 * Does not own: serving the module (`main/protocol/`) or the attach (the probe worker).
 * Runs in: Electron renderer (sandboxed).
 */
import { attachProbeWorkers, compileModule } from './kernel-workers.ts';
import { askProbeWorker } from './probe-client.ts';
import { publishError, publishResult } from './spike-result.ts';

const round = (ms: number): number => Math.round(ms * 100) / 100;

try {
  const started = performance.now();
  const module = await compileModule();
  const compileMs = performance.now() - started;
  const { workers, selfTestsOk, slowestSelfTestMs } = await attachProbeWorkers(module, 2);
  const golden = await Promise.all(
    workers.map(({ worker }) => askProbeWorker(worker, { kind: 'golden' })),
  );
  for (const { worker } of workers) worker.close();
  const goldenTs = golden.every((reply) => reply.ts);
  const goldenWasm = golden.every((reply) => reply.wasm);
  const distinctBlocks = new Set(workers.map(({ workerIndex }) => workerIndex)).size;
  publishResult({
    outcome:
      selfTestsOk && goldenTs && goldenWasm && distinctBlocks === workers.length ? 'pass' : 'fail',
    measured: {
      compileStreamingMs: round(compileMs),
      workers: workers.length,
      distinctBlocks,
      selfTestsOk,
      slowestSelfTestMs: round(slowestSelfTestMs),
      goldenTs,
      goldenWasm,
    },
    note: 'compiled as it streamed through app:// under the strict policy, posted to workers and instantiated there',
  });
} catch (error) {
  publishError(error);
}
