/**
 * `pnpm spike <id>` and `pnpm test:spikes`: the spikes by name, one or all, and their one report
 * (M0 plan 7.9, 10.4).
 *
 * @remarks
 * Owns: which launcher runs which spike, merging each record into the per-system report, and the
 * suite's order and exit status.
 * Does not own: the spikes themselves (`electron-spike.ts`, `playwright-spike.ts`, `s08.ts`) or the
 * report's text form (`electron-spike.ts`, `writeSpikeRecord`, the one writer). A later task adds its
 * spike to `SPIKES`.
 * Runs in: Node 24 and 26 only.
 *
 * The suite runs the same launchers on the same pages as `pnpm spike`, so there is one path to a
 * record. S-08 runs in Node; its record joins the report under the runtime of the last spike that
 * named one, and only here: `pnpm tools spike S-08`, which every check runs, leaves the report alone.
 */
import { runKernelsBuild } from '../kernels/build.ts';
import { ELECTRON_SPIKES, runElectronSpike, writeSpikeRecord } from './electron-spike.ts';
import { PLAYWRIGHT_SPIKES, runPlaywrightSpike } from './playwright-spike.ts';
import { runS08, type SpikeRecord } from './s08.ts';

/** A spike that runs in the application. */
export type AppSpike = (typeof ELECTRON_SPIKES)[number] | (typeof PLAYWRIGHT_SPIKES)[number];

/** Every spike that has a launcher, in the order of the suite: S-08 last (see the header). */
export const SPIKES: readonly (AppSpike | 'S-08')[] = [
  ...[...ELECTRON_SPIKES, ...PLAYWRIGHT_SPIKES].sort(),
  'S-08',
];

type Versions = Readonly<Record<string, string>>;

/** Runs one spike in the application and merges its record into the report; returns both. */
export async function runAndRecord(
  root: string,
  id: AppSpike,
): Promise<{ record: SpikeRecord; versions: Versions; file: string }> {
  const driven = PLAYWRIGHT_SPIKES.find((spike) => spike === id);
  const launched = ELECTRON_SPIKES.find((spike) => spike === id);
  const { record, versions } =
    driven !== undefined
      ? await runPlaywrightSpike(root, driven)
      : await runElectronSpike(root, launched ?? 'S-01');
  return { record, versions, file: writeSpikeRecord(root, record, versions) };
}

/** Runs every spike; a spike that cannot run is named and fails the suite, and the others go on. */
export async function runSpikeSuite(root: string): Promise<{ output: string[]; status: number }> {
  const output: string[] = [];
  let status = 0;
  let versions: Versions = {};
  for (const id of SPIKES) {
    try {
      let record: SpikeRecord;
      if (id === 'S-08') {
        const kernels = runKernelsBuild(root, ['--check']);
        if (kernels.status !== 0) throw new Error(kernels.output.join('\n'));
        record = await runS08(root);
        writeSpikeRecord(root, record, versions);
      } else {
        const run = await runAndRecord(root, id);
        record = run.record;
        versions = run.versions;
      }
      output.push(`test:spikes: ${id} ${record.outcome}`);
      if (record.outcome === 'fail') {
        output.push(`test:spikes: ${id}: ${record.note}`);
        status = 1;
      }
    } catch (error) {
      output.push(
        `test:spikes: ${id} did not run: ${error instanceof Error ? error.message : String(error)}`,
      );
      status = 1;
    }
  }
  return { output, status };
}
