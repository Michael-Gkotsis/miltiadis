/**
 * Spike S-04: `worker_threads` inside a utility process over one shared Wasm memory (M0 plan 10.4).
 *
 * @remarks
 * Owns: the criterion: 3 threads attach to one memory, pass the self-test and end by themselves; with
 * it, the golden digest in the utility process (plan 10.3) and the identity goldens of `domain` there
 * (M1 plan 14, exit item 2).
 * Does not own: the process and its threads (`../probe/utility-entry.ts`, `utility-thread.ts`) or the
 * process of the identity goldens (`s04-entry.ts`).
 * Runs in: Electron main, in a build made with `--mode spike` only.
 */
import { IDENTITY_ANSWERS, type IdentityDigests } from '@miltiadis/domain/testing';
import { utilityProcess } from 'electron';
import { askProbeUtility } from '../probe/utility-client.ts';
import type { PageResult } from './run-spike.ts';

const THREADS = 3;

/** The digests that the process on `entry` sends. */
function digestsInUtility(entry: string): Promise<IdentityDigests> {
  return new Promise((resolve, reject) => {
    const child = utilityProcess.fork(entry);
    child.once('message', (digests: IdentityDigests) => {
      resolve(digests);
      child.kill();
    });
    child.once('exit', (code) => {
      reject(new Error(`identity process exited ${String(code)}`));
    });
  });
}

/**
 * Runs the spike; `entry` is the built utility entry, `kernelsFile` the built kernel module and
 * `identityEntry` the built `s04-entry.js`.
 */
export async function runS04(
  entry: string,
  kernelsFile: string,
  identityEntry: string,
): Promise<PageResult> {
  const started = performance.now();
  const { reports, exitCodes } = await askProbeUtility(
    entry,
    { kind: 'threads', kernelsFile, threads: THREADS },
    (facts) => {
      console.error('S-04 fault', facts);
    },
  );
  const digests = await digestsInUtility(identityEntry);
  const isIdentical = JSON.stringify(digests) === JSON.stringify(IDENTITY_ANSWERS);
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
    'identity.utility.detMath': digests.detMath,
    'identity.utility.geo': digests.geo,
    'identity.utility.referenceSystems': digests.referenceSystems,
  };
  const threadsHold =
    measured.distinctBlocks === THREADS &&
    measured.cleanExits === THREADS &&
    measured.selfTestsOk &&
    measured.goldenTs &&
    measured.goldenWasm;
  const pass = threadsHold && isIdentical;
  return {
    outcome: pass ? 'pass' : 'fail',
    measured,
    note: pass
      ? 'three threads of one utility process share one Wasm memory; no fallback needed; the identity goldens hold'
      : threadsHold
        ? 'an identity golden differs in the utility process: the float code of domain gives other bits there'
        : 'failed: the S-04 fallback is one utility process per batch worker, each with its own terrain copy',
  };
}
