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
 * record. S-08 has two halves, Node worker threads and Web Workers, and one record. The check runs its
 * Node half alone (`pnpm tools spike S-08`), which needs no Electron and leaves the report alone;
 * `--web` runs both.
 */
import { ELECTRON_SPIKES, runElectronSpike, writeSpikeRecord } from './electron-spike.ts';
import { PLAYWRIGHT_SPIKES, runPlaywrightSpike } from './playwright-spike.ts';
import { mergeS08, runS08, type SpikeRecord } from './s08.ts';

/** A spike by its id. */
export type SpikeId = (typeof ELECTRON_SPIKES)[number] | (typeof PLAYWRIGHT_SPIKES)[number];

/** Every spike that has a launcher, in the order of the suite. */
export const SPIKES: readonly SpikeId[] = [...ELECTRON_SPIKES, ...PLAYWRIGHT_SPIKES].sort();

/** Runs one spike, whole, and merges its record into the report; returns both. */
export async function runAndRecord(
  root: string,
  id: SpikeId,
): Promise<{ record: SpikeRecord; file: string }> {
  const driven = PLAYWRIGHT_SPIKES.find((spike) => spike === id);
  const launched = ELECTRON_SPIKES.find((spike) => spike === id);
  const run =
    launched === undefined
      ? await runPlaywrightSpike(root, driven ?? 'S-06')
      : await runElectronSpike(root, launched);
  const record = id === 'S-08' ? mergeS08(await runS08(root), run.record) : run.record;
  return { record, file: writeSpikeRecord(root, record, run.versions) };
}

/** Runs every spike; a spike that cannot run is named and fails the suite, and the others go on. */
export async function runSpikeSuite(root: string): Promise<{ output: string[]; status: number }> {
  const output: string[] = [];
  let status = 0;
  for (const id of SPIKES) {
    try {
      const { record } = await runAndRecord(root, id);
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
