/**
 * The spikes that Playwright drives: S-06 and S-15 (M0 plan 10.4).
 *
 * @remarks
 * Owns: what each needs before it can run (S-06 the spike build, packaged with the fuses of the
 * end-to-end flavour), running its spec and reading the result into a record.
 * Does not own: the measurement and the criterion (`packages/app/e2e/specs/spikes/`), the package the
 * journeys drive (S-15 uses it: `pnpm package:e2e` first) or writing the report (`electron-spike.ts`).
 * Runs in: Node 24 and 26 only.
 */
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runPlaywright } from '../e2e/playwright.ts';
import { runKernelsBuild } from '../kernels/build.ts';
import { packageSpikeBuild } from '../release/package.ts';
import { buildSpikeMode } from './electron-spike.ts';
import type { SpikeRecord } from './s08.ts';

/** The spikes this module runs. */
export const PLAYWRIGHT_SPIKES = ['S-06', 'S-15'] as const;

const TITLES: Readonly<Record<(typeof PLAYWRIGHT_SPIKES)[number], string>> = {
  'S-06':
    'Touch injection and the input contract: pan within 2 px, pinch zoom, onPress once on a tap, a long-press menu',
  'S-15':
    'The map without a GPU: drawn in software with --enable-unsafe-swiftshader, the blocking message without it',
};

/** What a spike spec writes (`packages/app/e2e/fixtures/spike.ts`). */
interface SpecOutput {
  readonly page: Omit<SpikeRecord, 'id' | 'title'>;
  readonly versions: Readonly<Record<string, string>>;
}

/** Runs one spike with Playwright and returns its record. */
export async function runPlaywrightSpike(
  root: string,
  id: (typeof PLAYWRIGHT_SPIKES)[number],
): Promise<{ record: SpikeRecord; versions: Readonly<Record<string, string>> }> {
  const temporary = realpathSync.native(mkdtempSync(join(tmpdir(), 'miltiadis-spike-run-')));
  try {
    const out = join(temporary, 'result.json');
    const env: Record<string, string> = { MILTIADIS_SPIKE_OUT: out };
    if (id === 'S-06') {
      const kernels = runKernelsBuild(root, ['--check']);
      if (kernels.status !== 0) throw new Error(kernels.output.join('\n'));
      buildSpikeMode(root);
      env['MILTIADIS_SPIKE_APP'] = await packageSpikeBuild(root, join(temporary, 'package'), 'e2e');
    }
    const spec = `${id.replace('-', '').toLowerCase()}.spike`;
    const status = runPlaywright(root, ['--project=spikes', spec], env);
    if (!existsSync(out)) {
      throw new Error(`${id}: Playwright wrote no result (exit ${String(status)})`);
    }
    const { page, versions } = JSON.parse(readFileSync(out, 'utf8')) as SpecOutput;
    const record = { id, title: TITLES[id], ...page, note: page.note.slice(0, 400) };
    return { record, versions };
  } finally {
    rmSync(temporary, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}
