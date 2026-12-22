/**
 * Spike S-10: a positional file read straight into the shared Wasm memory (M0 plan 10.4).
 *
 * @remarks
 * Owns: the criterion: every byte of 200 seeded ranges, read by `FileHandle.read` in the utility
 * process into a view of the memory, is right.
 * Does not own: the read (`../probe/utility-entry.ts`) or the file (`../probe/probe-file.ts`).
 * Runs in: Electron main, in a build made with `--mode spike` only.
 */
import { PROBE_FILE_BYTES, PROBE_SEED } from '../../ipc-contract/probe-pattern.ts';
import { writeProbeFile } from '../probe/probe-file.ts';
import { askProbeUtility } from '../probe/utility-client.ts';
import type { PageResult } from './run-spike.ts';

/** Runs the spike with its file in `folder`; `entry` is the built utility entry. */
export async function runS10(entry: string, folder: string): Promise<PageResult> {
  const file = await writeProbeFile(folder, PROBE_SEED, PROBE_FILE_BYTES);
  const { right, ranges } = await askProbeUtility(
    entry,
    { kind: 'read-into-shared', file, fileBytes: PROBE_FILE_BYTES, seed: PROBE_SEED },
    (facts) => {
      console.error('S-10 fault', facts);
    },
  );
  const pass = right === ranges;
  return {
    outcome: pass ? 'pass' : 'fail',
    measured: { ranges, right, fileBytes: PROBE_FILE_BYTES },
    note: pass
      ? 'Node reads a file at a position into a view of the shared Wasm memory; no copy needed'
      : 'failed: the S-10 fallback reads into a private buffer and copies',
  };
}
