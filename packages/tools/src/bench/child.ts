/**
 * Entry file of one benchmark process: runs one case and prints what it found as one line of JSON
 * (M0 plan 4.8: one benchmark per process).
 *
 * @remarks
 * Owns: the hand-over of one process: the case named by the first argument, then the calibration.
 * Does not own: running a case (`harness.ts`) or how many processes run (`harness.ts`).
 * Runs in: a Node 24 or 26 process that `harness.ts` starts.
 */
import { fileURLToPath } from 'node:url';
import { calibrate } from './calibrate.ts';
import { runInProcess } from './harness.ts';
import { allCases } from './registry.ts';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const found = allCases().find((each) => each.id === process.argv[2]);
if (found === undefined) throw new Error('bench: no such case');
const context = {
  root,
  isReference: false,
  profile: null,
  cloud: [],
  note: (line: string): void => {
    process.stderr.write(`${line}\n`);
  },
  // A case of its own process has no result file: what goes wrong ends the process.
  fail: (what: string): void => {
    throw new Error(what);
  },
  pack: null,
};
const measurements = await runInProcess(found, context);
process.stdout.write(`${JSON.stringify({ measurements, calibration: calibrate() })}\n`);
