/**
 * Spike S-04: `worker_threads` inside a utility process over one shared Wasm memory (M0 plan 10.4).
 *
 * @remarks
 * Owns: the criterion: 3 threads attach to one memory, pass the self-test and end by themselves; with
 * it, the golden digest in the utility process (plan 10.3).
 * Does not own: the process and its threads (`../probe/utility-entry.ts`, `utility-thread.ts`).
 * Runs in: Electron main, in a build made with `--mode spike` only.
 */
import { askProbeUtility } from '../probe/utility-client.ts';
import type { PageResult } from './run-spike.ts';

const THREADS = 3;

/** Runs the spike; `entry` is the built utility entry and `kernelsFile` the built kernel module. */
export async function runS04(entry: string, kernelsFile: string): Promise<PageResult> {
  const started = performance.now();
  const { reports, exitCodes } = await askProbeUtility(
    entry,
    { kind: 'threads', kernelsFile, threads: THREADS },
    (facts) => {
      console.error('S-04 fault', facts);
    },
  );
  const attached = reports.filter((report) => report.ok);
  const measured = {
    threads: THREADS,
    attached: attached.length,
    distinctBlocks: new Set(attached.map((report) => report.workerIndex)).size,
    selfTestsOk: attached.every((report) => report.selfTestOk),
    goldenTs: attached.every((report) => report.golden.ts),
    goldenWasm: attached.every((report) => report.golden.wasm),
    cleanExits: exitCodes.filter((code) => code === 0).length,
    ms: Math.round(performance.now() - started),
  };
  const pass =
    measured.distinctBlocks === THREADS &&
    measured.cleanExits === THREADS &&
    measured.selfTestsOk &&
    measured.goldenTs &&
    measured.goldenWasm;
  return {
    outcome: pass ? 'pass' : 'fail',
    measured,
    note: pass
      ? 'three threads of one utility process share one Wasm memory; no fallback needed'
      : 'failed: the S-04 fallback is one utility process per batch worker, each with its own terrain copy',
  };
}
