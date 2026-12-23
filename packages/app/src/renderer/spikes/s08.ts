/**
 * Canary S-08 in Web Workers: private stacks per instance on one shared memory (M0 plan 10.4; R4
 * WASM-13; risk R-03), and the golden digest in an Electron worker (plan 10.3).
 *
 * @remarks
 * Owns: the criterion in Web Workers: 3 workers x 10,000 stack probes at depth 24, each on its own
 * stack, change no word and leave every canary intact; the control run, with all workers on the
 * module's one default stack, does change words, which shows that the probe can see the fault. With
 * them: the golden digest comes out of a Web Worker of the window the same, by the TypeScript
 * reference and by the kernel, after `compileStreaming` through `app://` under the policy.
 * Does not own: the same spike on Node worker threads (`tools`, `spikes/s08.ts`), which explains the
 * control run's depth of 6, or the stress itself (`@miltiadis/terrain/kernels`).
 * Runs in: Electron renderer (sandboxed).
 *
 * R-03 has no fallback: a failed S-08 stops the milestone and goes to the owner.
 */
import { attachProbeWorkers, compileModule } from './kernel-workers.ts';
import { askProbeWorker } from './probe-client.ts';
import { publishError, publishResult } from './spike-result.ts';

const WORKERS = 3;
const ROUNDS = 10_000;

/** One run of every worker at the same time over a new shared memory. */
async function stress(module: WebAssembly.Module, depth: number, privateStack: boolean) {
  const { workers, selfTestsOk } = await attachProbeWorkers(module, WORKERS);
  const started = performance.now();
  const replies = await Promise.all(
    workers.map(({ worker }) =>
      askProbeWorker(worker, { kind: 'stack-stress', depth, rounds: ROUNDS, privateStack }),
    ),
  );
  const ms = Math.round(performance.now() - started);
  for (const { worker } of workers) worker.close();
  return {
    selfTestsOk,
    ms,
    mismatches: replies.reduce((sum, reply) => sum + reply.mismatches, 0),
    clean: replies.every((reply) => reply.canaryIntact && reply.statusOk && !reply.trapped),
  };
}

/** The golden digest in one Web Worker, by the TypeScript reference and by the kernel. */
async function golden(module: WebAssembly.Module) {
  const { workers } = await attachProbeWorkers(module, 1);
  const replies = await Promise.all(
    workers.map(({ worker }) => askProbeWorker(worker, { kind: 'golden' })),
  );
  for (const { worker } of workers) worker.close();
  return { ts: replies.every((reply) => reply.ts), wasm: replies.every((reply) => reply.wasm) };
}

try {
  const module = await compileModule();
  const digest = await golden(module);
  const own = await stress(module, 24, true);
  const shared = await stress(module, 6, false);
  const stacksHold = own.selfTestsOk && own.clean && own.mismatches === 0 && shared.mismatches > 0;
  const pass = stacksHold && digest.ts && digest.wasm;
  publishResult({
    outcome: pass ? 'pass' : 'fail',
    measured: {
      workers: WORKERS,
      rounds: ROUNDS,
      privateMismatches: own.mismatches,
      privateCanariesAndStatusOk: own.clean,
      privateSelfTestsOk: own.selfTestsOk,
      privateMs: own.ms,
      controlMismatches: shared.mismatches,
      controlMs: shared.ms,
      goldenTs: digest.ts,
      goldenWasm: digest.wasm,
    },
    note: pass
      ? 'private stacks hold in Web Workers; the shared-stack control run shows the fault; the golden digest holds'
      : stacksHold
        ? 'the golden digest differs in a Web Worker: the determinism contract is broken there (plan 10.3)'
        : 'S-08 failed in Web Workers. R-03 has no acceptable fallback: stop and escalate to the owner.',
  });
} catch (error) {
  publishError(error);
}
