/**
 * The Electron spike launcher (M0 plan 7.9, 10.4): `pnpm spike <id>` for each of `ELECTRON_SPIKES`, and the writer of the spike report.
 *
 * @remarks
 * Owns: building the application in spike mode; packaging that build for S-12 and S-17; starting
 * Electron on a spike (under Xvfb when there is no display; S-12 and S-17 with a throw-away user-data
 * folder); reading its result; for S-17 the fuse read-back and the digest of the built kernel module;
 * and merging the record into the per-system spike report
 * `docs/spikes/M0-spike-report.<system>.json` (M0 plan 3.10).
 * Does not own: the pages and the pass criteria (`packages/app/src/renderer/spikes/`; those
 * of S-04, S-10, S-12 and S-17 in `packages/app/src/main/spike/`), S-08's half on Node (`s08.ts`), the driver
 * in main (`packages/app/src/main/spike/run-spike.ts`), packaging (`../release/package.ts`), the
 * spikes that Playwright drives (`playwright-spike.ts`), running them all (`suite.ts`) or the
 * hand-written decision text of the report.
 * Runs in: Node 24 and 26 only.
 *
 * S-12 must hold in the packaged application with the fuses set, and S-17 is about the package, so
 * both run a packaged spike build, made in a temporary folder and removed afterwards. It is never a
 * release artefact (`../release/package.ts`).
 *
 * The launcher is the CI launcher of plan 1.4 row 11: in CI it alone passes `--enable-unsafe-swiftshader`;
 * as root on Linux (the CI container) it passes `--no-sandbox` (`../release/launch.ts`).
 */
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SpikeReport } from '@miltiadis/domain';
import { runKernelsBuild } from '../kernels/build.ts';
import { readKernels } from '../release/build-manifest.ts';
import { fuseProblems, fuseTable } from '../release/fuses.ts';
import { launchFlags, withDisplay } from '../release/launch.ts';
import { packageSpikeBuild } from '../release/package.ts';
import type { SpikeRecord } from './s08.ts';

/** The spikes this launcher runs. */
export const ELECTRON_SPIKES = [
  'S-01',
  'S-02',
  'S-03',
  'S-04',
  'S-05',
  'S-08',
  'S-09',
  'S-10',
  'S-11',
  'S-12',
  'S-14',
  'S-17',
] as const;

/** The spikes that run in a packaged spike build. */
const PACKAGED: readonly string[] = ['S-12', 'S-17'];

const TITLES: Readonly<Record<(typeof ELECTRON_SPIKES)[number], string>> = {
  'S-01':
    'Isolation under app:// (PA-2): crossOriginIsolated and SharedArrayBuffer in window and worker',
  'S-02': 'Shared memory between window, worker and a second worker: Atomics.add and Atomics.wait',
  'S-03': 'Ranged reads through app:// (200 seeded 64 KiB ranges, bytes checked; p95 recorded)',
  'S-04': 'worker_threads inside a utility process: 3 threads attach to one shared Wasm memory',
  'S-05': 'Buffer ceiling and behaviour at the limit; commit charged on reserve (Windows)',
  'S-08': 'Private stacks per instance on one shared memory (WASM-13)',
  'S-09':
    'Wasm loading in the renderer: compileStreaming through app://, instantiated in Web Workers',
  'S-10': 'Positional file read into the shared Wasm memory in the utility process (Node 24)',
  'S-11':
    'MapLibre, React, React Aria and Zod under the strict policy: no violation, dialog and popover focus, targets of 44 px',
  'S-12':
    'node:sqlite (DB-13): the six points in main, a database thread, the utility process and a thread inside it',
  'S-14':
    "WebGPU probe: a valid GpuProbe from the product's worker; a software adapter is unavailable",
  'S-17':
    'Packaging: all nine fuses set, confirmed by read-back; kernels.wasm read from app.asar with no temporary extraction',
};

/** What main writes for the launcher (`packages/app/src/main/spike/run-spike.ts`). */
interface SpikeOutput {
  readonly id: string;
  readonly page: {
    readonly outcome: 'pass' | 'fail' | 'fallback-taken';
    readonly measured: Readonly<Record<string, number | boolean | string>>;
    readonly note: string;
  } | null;
  readonly extra: Readonly<Record<string, number | boolean | string>>;
  readonly versions: Readonly<Record<string, string>>;
}

function run(
  command: string,
  args: readonly string[],
  cwd: string,
  timeout: number,
  env: NodeJS.ProcessEnv = process.env,
): { status: number | null; text: string } {
  const result = spawnSync(command, args, {
    cwd,
    env,
    encoding: 'utf8',
    timeout,
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error !== undefined) throw new Error(`${command}: ${result.error.message}`);
  return { status: result.status, text: `${result.stdout}${result.stderr}` };
}

/** The Electron executable of `packages/app`; downloads it (checksum-verified by `@electron/get`) when absent. */
function electronPath(appDir: string): string {
  const electronDir = join(appDir, 'node_modules', 'electron');
  const pathFile = join(electronDir, 'path.txt');
  if (!existsSync(pathFile)) {
    const install = run(process.execPath, [join(electronDir, 'install.js')], appDir, 600_000);
    if (install.status !== 0) throw new Error(`the Electron download failed:\n${install.text}`);
  }
  return join(electronDir, 'dist', readFileSync(pathFile, 'utf8'));
}

function commit(root: string): string {
  const result = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' });
  return result.status === 0 ? result.stdout.trim() : 'unknown';
}

/** Builds the application with the spike pages into `packages/app/out/spike`. */
export function buildSpikeMode(root: string): void {
  // The build takes the kernel module in.
  const kernels = runKernelsBuild(root, ['--check']);
  if (kernels.status !== 0) throw new Error(kernels.output.join('\n'));
  const appDir = join(root, 'packages', 'app');
  const viteBin = join(appDir, 'node_modules', 'electron-vite', 'bin', 'electron-vite.js');
  const build = run(
    process.execPath,
    [viteBin, 'build', '--mode', 'spike', '--outDir', 'out/spike'],
    appDir,
    300_000,
  );
  if (build.status !== 0) throw new Error(`the spike build failed:\n${build.text}`);
}

/** How S-17's record is completed by what only the launcher can see. */
function packagingRecord(
  root: string,
  wrongFuses: readonly string[],
  page: SpikeOutput['page'],
): SpikeRecord {
  const sameKernels = page?.measured['kernelsSha256'] === readKernels(root).record.sha256;
  const pass = page?.outcome === 'pass' && wrongFuses.length === 0 && sameKernels;
  return {
    id: 'S-17',
    title: TITLES['S-17'],
    // The plan's first choice, electron-builder's `electronFuses`, lacks one fuse of section 11.2.
    outcome: pass ? 'fallback-taken' : 'fail',
    measured: {
      ...(page?.measured ?? {}),
      fusesWritten: Object.keys(fuseTable('release')).length,
      fusesDiffering: wrongFuses.length,
      kernelsMatchBuild: sameKernels,
    },
    note: (pass
      ? 'Fallback: @electron/fuses in an afterPack hook, because electronFuses has no wasmTrapHandlers. Nine fuses read back as set; kernels.wasm read from app.asar without extraction.'
      : [page?.note ?? 'no result within 180 s', ...wrongFuses].join('; ')
    ).slice(0, 400),
  };
}

/** Runs one spike in Electron and returns its record. */
export async function runElectronSpike(
  root: string,
  id: (typeof ELECTRON_SPIKES)[number],
): Promise<{ record: SpikeRecord; versions: Readonly<Record<string, string>>; log: string }> {
  const appDir = join(root, 'packages', 'app');
  const packaged = PACKAGED.includes(id);
  buildSpikeMode(root);

  const outFile = join(appDir, 'out', 'spike', `result-${id}.json`);
  rmSync(outFile, { force: true });
  const temporary = realpathSync.native(mkdtempSync(join(tmpdir(), 'miltiadis-spike-run-')));
  try {
    const flags = launchFlags(process.env['CI'] === 'true');
    // S-12 writes databases into the user-data folder, so a packaged run gets one of its own.
    if (packaged) flags.push(`--user-data-dir=${join(temporary, 'user-data')}`);
    const executable = packaged
      ? await packageSpikeBuild(root, join(temporary, 'package'))
      : electronPath(appDir);
    // The application's temporary folder, which S-17 searches for copies.
    const scratch = join(temporary, 'tmp');
    mkdirSync(scratch);
    const [command, args] = withDisplay(executable, [
      ...flags,
      ...(packaged ? [] : [join(appDir, 'out', 'spike', 'main', 'index.js')]),
      `--miltiadis-spike=${id}`,
      `--miltiadis-spike-out=${outFile}`,
    ]);
    const env = packaged
      ? { ...process.env, TMPDIR: scratch, TMP: scratch, TEMP: scratch }
      : process.env;
    const launched = run(command, args, appDir, 180_000, env);
    if (!existsSync(outFile)) {
      throw new Error(
        `${id}: Electron wrote no result (exit ${String(launched.status)}):\n${launched.text.slice(-2000)}`,
      );
    }
    const output = JSON.parse(readFileSync(outFile, 'utf8')) as SpikeOutput;
    const page = output.page;
    const wrongFuses = packaged ? await fuseProblems(executable, fuseTable('release')) : [];
    const record: SpikeRecord =
      id === 'S-17'
        ? packagingRecord(root, wrongFuses, page)
        : {
            id,
            title: TITLES[id],
            outcome: wrongFuses.length === 0 ? (page?.outcome ?? 'fail') : 'fail',
            measured: {
              ...(page?.measured ?? {}),
              ...output.extra,
              ...(packaged ? { packagedWithReleaseFuses: wrongFuses.length === 0 } : {}),
            },
            note: (page?.note ?? 'the page gave no result within 120 s').slice(0, 400),
          };
    return { record, versions: output.versions, log: launched.text };
  } finally {
    rmSync(temporary, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}

/** Merges `record` into `docs/spikes/M0-spike-report.<system>.json` (created when absent) and returns its path. A spike that ran no Electron gives no versions; those of the report stay. */
export function writeSpikeRecord(
  root: string,
  record: SpikeRecord,
  versions: Readonly<Record<string, string>>,
): string {
  const system = process.platform === 'win32' ? 'win32' : 'linux';
  const dir = join(root, 'docs', 'spikes');
  const file = join(dir, `M0-spike-report.${system}.json`);
  const existing = existsSync(file)
    ? SpikeReport.parse(JSON.parse(readFileSync(file, 'utf8')))
    : undefined;
  const others = (existing?.spikes ?? []).filter((spike) => spike.id !== record.id);
  const report = SpikeReport.parse({
    kind: 'spike-report',
    schemaVersion: 1,
    system,
    commit: commit(root),
    runtime: {
      electron: versions['electron'] ?? existing?.runtime.electron ?? 'unknown',
      chromium: versions['chromium'] ?? existing?.runtime.chromium ?? 'unknown',
      node: versions['node'] ?? existing?.runtime.node ?? 'unknown',
      v8: versions['v8'] ?? existing?.runtime.v8 ?? 'unknown',
      sqlite: versions['sqlite'] ?? existing?.runtime.sqlite ?? 'unknown',
    },
    spikes: [...others, record].sort((a, b) => a.id.localeCompare(b.id)),
  });
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, `${JSON.stringify(report, null, 2)}\n`);
  return file;
}
