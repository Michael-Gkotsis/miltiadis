/**
 * `pnpm spike <id>` and `pnpm test:spikes`: the platform canaries by name, one or all, and their one
 * report (M0 plan 7.9, 10.4; test-strategy C7; ADR-0041).
 *
 * @remarks
 * Owns: which canaries `test:spikes` runs, merging each record into the per-system report, and the
 * suite's order and exit status.
 * Does not own: the canaries themselves (`electron-spike.ts`, `s08.ts`), the offline one (S-18,
 * `../offline/`) or the report's text form (`electron-spike.ts`, `writeSpikeRecord`, the one writer).
 * Runs in: Node 24 and 26 only.
 *
 * The suite runs the same launcher on the same pages as `pnpm spike`, so there is one path to a
 * record. S-08 has two halves, Node worker threads and Web Workers, and one record. `pnpm check` runs
 * the Node half alone (`pnpm tools spike S-08`), which needs no Electron and leaves the report alone;
 * `--web` runs both.
 */
import { ELECTRON_SPIKES, runElectronSpike, writeSpikeRecord } from './electron-spike.ts';
import { mergeS08, runS08, type SpikeRecord } from './s08.ts';

/** A canary that Electron runs, by its id. */
export type SpikeId = (typeof ELECTRON_SPIKES)[number];

/** Every one of them, in the order of the suite. */
export const SPIKES: readonly SpikeId[] = ELECTRON_SPIKES;

/** Runs one canary, whole, and merges its record into the report; returns both. */
export async function runAndRecord(
  root: string,
  id: SpikeId,
): Promise<{ record: SpikeRecord; file: string }> {
  const run = await runElectronSpike(root, id);
  const record = id === 'S-08' ? mergeS08(await runS08(root), run.record) : run.record;
  return { record, file: writeSpikeRecord(root, record, run.versions) };
}

/** Runs every canary; one that cannot run is named and fails the suite, and the others go on. */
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
