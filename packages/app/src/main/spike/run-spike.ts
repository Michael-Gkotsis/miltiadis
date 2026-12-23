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
 * The page's result is read with `executeJavaScript` in the page's world: no IPC channel carries it
 * and none is added for it.
 */
import { writeFile } from 'node:fs/promises';

/** The spikes without a page: main runs them (`s04-run.ts`, `s10-run.ts`, `s12-run.ts`, `s17-run.ts`). */
const MAIN_SPIKES = ['S-04', 'S-10', 'S-12', 'S-17'] as const;
/** One of them. */
export type MainSpikeId = (typeof MAIN_SPIKES)[number];

/** The page of each spike that has one, under `app://bundle`. */
export const SPIKE_PAGES = {
  'S-01': '/spikes/s01.html',
  'S-02': '/spikes/s02.html',
  'S-03': '/spikes/s03.html',
  'S-05': '/spikes/s05.html',
  'S-08': '/spikes/s08.html',
  'S-09': '/spikes/s09.html',
  'S-11': '/spikes/s11.html',
  'S-14': '/spikes/s14.html',
} as const;

/** The spikes that run at M0 through the launcher. */
export type SpikeId = keyof typeof SPIKE_PAGES | MainSpikeId;

/** What the launcher asked for, from the command line. */
export interface SpikeRequest {
  readonly id: SpikeId;
  /** The file to write the record to. */
  readonly outFile: string;
}

const ID_FLAG = '--miltiadis-spike=';
const OUT_FLAG = '--miltiadis-spike-out=';

/** Whether main runs the spike itself. */
export const isMainSpike = (id: string): id is MainSpikeId =>
  (MAIN_SPIKES as readonly string[]).includes(id);

const isSpikeId = (id: string): id is SpikeId => isMainSpike(id) || Object.hasOwn(SPIKE_PAGES, id);

/** Reads the launcher's arguments; `null` when the process was not started as a spike. */
export function readSpikeRequest(argv: readonly string[]): SpikeRequest | null {
  const id = argv.find((a) => a.startsWith(ID_FLAG))?.slice(ID_FLAG.length);
  const outFile = argv.find((a) => a.startsWith(OUT_FLAG))?.slice(OUT_FLAG.length);
  if (id === undefined || outFile === undefined) return null;
  if (!isSpikeId(id)) throw new Error(`spike.unknown: ${id}`);
  return { id, outFile };
}

/** What a spike page publishes. */
export interface PageResult {
  readonly outcome: 'pass' | 'fail' | 'fallback-taken';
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
  /** Further measurements main took itself (S-03's `registerSource` comparison, S-05's commit). */
  readonly extra: Readonly<Record<string, number | boolean | string>>;
  readonly versions: Readonly<Record<string, string>>;
}

/** Writes the record for the launcher. */
export async function writeSpikeOutput(request: SpikeRequest, output: SpikeOutput): Promise<void> {
  await writeFile(request.outFile, JSON.stringify(output), 'utf8');
}
