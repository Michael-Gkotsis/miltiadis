/**
 * The seeded probe file (M0 plan 2.5, 4.9).
 *
 * @remarks
 * Owns: writing the probe file, 64 MiB of the seeded pattern, into a folder that main then mounts as `~probe`.
 * Does not own: the pattern (`ipc-contract/probe-pattern.ts`), the mount (`protocol/roots.ts`) or the
 * reads (`../../workers/probe/ranged-read.ts`, `utility-entry.ts`).
 * Runs in: Electron main.
 */
import { open } from 'node:fs/promises';
import { join } from 'node:path';
import { fillProbeBytes } from '../../ipc-contract/probe-pattern.ts';

const CHUNK_BYTES = 1024 * 1024;

/** Writes `probe.bin` (`bytes` long, content from `seed`) into `dir` and returns its path. */
export async function writeProbeFile(dir: string, seed: number, bytes: number): Promise<string> {
  const path = join(dir, 'probe.bin');
  const handle = await open(path, 'w');
  try {
    const chunk = new Uint8Array(CHUNK_BYTES);
    for (let written = 0; written < bytes; written += CHUNK_BYTES) {
      const view = chunk.subarray(0, Math.min(CHUNK_BYTES, bytes - written));
      fillProbeBytes(seed, written, view);
      await handle.write(view);
    }
  } finally {
    await handle.close();
  }
  return path;
}
