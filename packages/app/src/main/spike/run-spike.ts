/**
 * The spike driver: loads a spike page, waits for its result and hands the result to the launcher
 * (M0 plan 10.4, `pnpm spike <id>`).
 *
 * @remarks
 * Owns: the argument contract with the launcher, the poll for `globalThis.__spikeResult`, and the
 * record written to the output file.
 * Does not own: the pages (`renderer/spikes/`), the report file (`@miltiadis/tools`, which adds the
 * title and the commit), the window or the lock-down.
 * Runs in: Electron main, in a build made with `--mode spike` only: the composition root reaches this
 * module through a branch on `import.meta.env.MODE`, which the bundler removes from every other mode.
 *
 * The page's result is read with `executeJavaScript` in the page's world: no IPC channel exists for
 * it and none is added (M00-T14 owns the channels).
 */
import { writeFile } from 'node:fs/promises';

/** The spikes that run at M0 through the launcher. */
export type SpikeId = 'S-01' | 'S-03';

/** The page of each spike, under `app://bundle`. */
export const SPIKE_PAGES: Readonly<Record<SpikeId, string>> = {
  'S-01': '/spikes/s01.html',
  'S-03': '/spikes/s03.html',
};

/** What the launcher asked for, from the command line. */
export interface SpikeRequest {
  readonly id: SpikeId;
  /** The file to write the record to. */
  readonly outFile: string;
}

const ID_FLAG = '--miltiadis-spike=';
const OUT_FLAG = '--miltiadis-spike-out=';

/** Reads the launcher's arguments; `null` when the process was not started as a spike. */
export function readSpikeRequest(argv: readonly string[]): SpikeRequest | null {
  const id = argv.find((a) => a.startsWith(ID_FLAG))?.slice(ID_FLAG.length);
  const outFile = argv.find((a) => a.startsWith(OUT_FLAG))?.slice(OUT_FLAG.length);
  if (id === undefined || outFile === undefined) return null;
  if (id !== 'S-01' && id !== 'S-03') throw new Error(`spike.unknown: ${id}`);
  return { id, outFile };
}

/** What a spike page publishes. */
export interface PageResult {
  readonly outcome: 'pass' | 'fail';
  readonly measured: Readonly<Record<string, number | boolean | string>>;
  readonly note: string;
}

/** The part of a `WebContents` that the poll uses. */
export interface PageContents {
  executeJavaScript(code: string): Promise<unknown>;
}

/** Polls the page for its result; resolves `null` when `timeoutMs` pass first. */
export async function waitForPageResult(
  contents: PageContents,
  timeoutMs: number,
  pollMs = 200,
): Promise<PageResult | null> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = await contents.executeJavaScript('globalThis.__spikeResult ?? null');
    if (value !== null && typeof value === 'object') return value as PageResult;
    await new Promise<void>((resolve) => setTimeout(resolve, pollMs));
  }
  return null;
}

/** The record the launcher reads back. */
export interface SpikeOutput {
  readonly id: SpikeId;
  readonly page: PageResult | null;
  /** Further measurements main took itself (S-03's `registerSource` comparison). */
  readonly extra: Readonly<Record<string, number | boolean | string>>;
  readonly versions: Readonly<Record<string, string>>;
}

/** Writes the record for the launcher. */
export async function writeSpikeOutput(request: SpikeRequest, output: SpikeOutput): Promise<void> {
  await writeFile(request.outFile, JSON.stringify(output), 'utf8');
}
