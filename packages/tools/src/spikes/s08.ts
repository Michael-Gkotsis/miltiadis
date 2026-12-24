/**
 * Spike S-08 on Node worker threads: private stacks per instance on one shared memory (M0 plan
 * 10.4; R4 WASM-13; risk R-03). `pnpm tools spike S-08`.
 *
 * @remarks
 * Owns: the S-08 criterion and its record. Pass: 3 threads x 10,000 calls of `tk_stack_probe` at
 * depth 24, each on its own stack in its worker block, give zero mismatches with every canary
 * intact; and the control run, with the stack pointer left at the module's default (one stack shared
 * by all threads), gives mismatches above zero, which shows the probe can see the fault.
 * Does not own: the threads (`src/kernels/kernel-threads.ts`); the spike report file (`suite.ts`); S-08
 * in Web Workers (`packages/app/src/renderer/spikes/s08.ts`), which `mergeS08` joins with this one.
 * Runs in: Node 24 and 26 only.
 *
 * The control run uses depth 6, not 24: the default stack is the linker's 64 KiB at the bottom of the
 * memory (`-z stack-size=65536`, plan 7.3), and 24 levels of 8 KiB would run below address 0 and
 * trap instead of overwriting. Six levels (48 KiB) fit, so only the sharing can change a word.
 *
 * R-03 has no fallback: a failed S-08 stops the milestone and goes to the owner.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { compileKernels, createSmallestMemory } from '@miltiadis/terrain/kernels';
import { runKernelThreads, type KernelThreadResult } from '../kernels/kernel-threads.ts';

/** One entry of the spike report's `spikes` list (M0 plan 3.10). */
export interface SpikeRecord {
  readonly id: string;
  readonly title: string;
  readonly outcome: 'pass' | 'fail' | 'fallback-taken' | 'not-run';
  readonly measured: Readonly<Record<string, number | boolean | string>>;
  readonly note: string;
}

/** The one record of S-08 from its two halves: Node worker threads and Web Workers. */
export function mergeS08(node: SpikeRecord, web: SpikeRecord): SpikeRecord {
  const prefixed = (prefix: string, { measured }: SpikeRecord) =>
    Object.entries(measured).map(([name, value]) => [`${prefix}.${name}`, value]);
  const failed = [node, web].find((half) => half.outcome === 'fail');
  return {
    ...web,
    title: `${web.title}, Node worker threads and Web Workers`,
    outcome: failed === undefined ? 'pass' : 'fail',
    measured: Object.fromEntries([...prefixed('node', node), ...prefixed('web', web)]) as Record<
      string,
      number | boolean | string
    >,
    note: (failed ?? node).note,
  };
}

const THREADS = 3;
const ROUNDS = 10_000;
const DEPTH = 24;
const CONTROL_DEPTH = 6;
const SEED = 0x5eed;

/** Totals over the threads of one run. */
function totals(results: readonly KernelThreadResult[]): {
  attached: number;
  mismatches: number;
  canaries: boolean;
  status: boolean;
  traps: number;
  selfTests: boolean;
  ms: number;
} {
  const ran = results.flatMap((r) => ('workerIndex' in r ? [r] : []));
  return {
    attached: ran.length,
    mismatches: ran.reduce((sum, r) => sum + r.mismatches, 0),
    canaries: ran.every((r) => r.canaryIntact),
    status: ran.every((r) => r.statusOk),
    traps: ran.filter((r) => r.trapped).length,
    selfTests: ran.every((r) => r.selfTestOk !== false),
    ms: ran.reduce((most, r) => Math.max(most, r.ms), 0),
  };
}

/** Runs S-08 with the module that `pnpm kernels:build` wrote under `root`. */
export async function runS08(root: string): Promise<SpikeRecord> {
  const bytes = new Uint8Array(
    readFileSync(join(root, 'packages', 'terrain', 'dist', 'kernels', 'kernels.wasm')),
  );
  const module = await compileKernels(bytes);
  const job = { rounds: ROUNDS, seed: SEED };
  const own = totals(
    await runKernelThreads(module, createSmallestMemory(), THREADS, {
      ...job,
      depth: DEPTH,
      privateStack: true,
      selfTest: true,
    }),
  );
  const shared = totals(
    await runKernelThreads(module, createSmallestMemory(), THREADS, {
      ...job,
      depth: CONTROL_DEPTH,
      privateStack: false,
      selfTest: false,
    }),
  );
  const pass =
    own.attached === THREADS &&
    own.mismatches === 0 &&
    own.canaries &&
    own.status &&
    own.traps === 0 &&
    own.selfTests &&
    shared.attached === THREADS &&
    shared.mismatches > 0;
  return {
    id: 'S-08',
    title: 'Private stacks per instance on one shared memory (WASM-13), Node worker threads',
    outcome: pass ? 'pass' : 'fail',
    measured: {
      threads: THREADS,
      rounds: ROUNDS,
      depth: DEPTH,
      privateMismatches: own.mismatches,
      privateCanariesIntact: own.canaries,
      privateStatusOk: own.status,
      privateTraps: own.traps,
      privateSelfTestsOk: own.selfTests,
      privateSlowestThreadMs: own.ms,
      controlDepth: CONTROL_DEPTH,
      controlMismatches: shared.mismatches,
      controlTraps: shared.traps,
      controlSlowestThreadMs: shared.ms,
      runtime: `node ${process.version}`,
      system: process.platform,
    },
    note: pass
      ? 'Private stacks hold: no word changed in 30,000 probes at depth 24 and every canary is intact; the shared-stack control run shows the fault.'
      : 'S-08 failed. R-03 has no acceptable fallback: stop and escalate to the owner; the interim is one Wasm worker at a time.',
  };
}
