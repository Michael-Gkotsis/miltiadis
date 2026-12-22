/**
 * The Electron spike launcher: `pnpm spike S-01`, `S-02`, `S-03`, `S-11` and `S-12` (M0 plan 7.9,
 * 10.4).
 *
 * @remarks
 * Owns: building the application in spike mode, starting Electron on a spike (under Xvfb when there
 * is no display; S-12 with a throw-away user-data folder), reading its result, and merging the record into the per-system spike
 * report `docs/spikes/M0-spike-report.<system>.json` (M0 plan 3.10).
 * Does not own: the pages and the pass criteria (`packages/app/src/renderer/spikes/`; S-12's in
 * `packages/app/src/main/spike/s12-run.ts`), the driver in main
 * (`packages/app/src/main/spike/run-spike.ts`) or the hand-written decision text of the report.
 * Runs in: Node 24 and 26 only. T18 wraps the same pages in the Playwright spike suite and leaves their
 * criteria unchanged.
 *
 * The launcher is the CI launcher of plan 1.4 row 11: in CI it alone passes `--enable-unsafe-swiftshader`;
 * as root on Linux (the CI container) it passes `--no-sandbox`, because Chromium's process sandbox cannot
 * start for root. The window option `sandbox: true` is a separate setting and stays on.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir, userInfo } from 'node:os';
import { join } from 'node:path';
import { SpikeReport } from '@miltiadis/domain';
import type { SpikeRecord } from './s08.ts';

/** The spikes this launcher runs. */
export const ELECTRON_SPIKES = ['S-01', 'S-02', 'S-03', 'S-11', 'S-12'] as const;

const TITLES: Readonly<Record<(typeof ELECTRON_SPIKES)[number], string>> = {
  'S-01':
    'Isolation under app:// (PA-2): crossOriginIsolated and SharedArrayBuffer in window and worker',
  'S-02': 'Shared memory between window, worker and a second worker: Atomics.add and Atomics.wait',
  'S-03': 'Ranged reads through app:// (200 seeded 64 KiB ranges, bytes checked; p95 recorded)',
  'S-11':
    'MapLibre, React, React Aria and Zod under the strict policy: no violation, dialog and popover focus, targets of 44 px',
  'S-12':
    'node:sqlite (DB-13): the six points in main, a database thread, the utility process and a thread inside it',
};

/** What main writes for the launcher (`packages/app/src/main/spike/run-spike.ts`). */
interface SpikeOutput {
  readonly id: string;
  readonly page: {
    readonly outcome: 'pass' | 'fail';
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
): { status: number | null; text: string } {
  const result = spawnSync(command, args, {
    cwd,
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

/** True when `xvfb-run` can be started. */
function hasXvfb(): boolean {
  return (
    spawnSync('xvfb-run', ['--help'], { encoding: 'utf8', timeout: 10_000 }).error === undefined
  );
}

function commit(root: string): string {
  const result = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' });
  return result.status === 0 ? result.stdout.trim() : 'unknown';
}

/** Runs one spike in Electron and returns its record. */
export function runElectronSpike(
  root: string,
  id: (typeof ELECTRON_SPIKES)[number],
): { record: SpikeRecord; versions: Readonly<Record<string, string>>; log: string } {
  const appDir = join(root, 'packages', 'app');
  const viteBin = join(appDir, 'node_modules', 'electron-vite', 'bin', 'electron-vite.js');
  const build = run(
    process.execPath,
    [viteBin, 'build', '--mode', 'spike', '--outDir', 'out/spike'],
    appDir,
    300_000,
  );
  if (build.status !== 0) throw new Error(`the spike build failed:\n${build.text}`);

  const outFile = join(appDir, 'out', 'spike', `result-${id}.json`);
  rmSync(outFile, { force: true });
  const flags: string[] = [];
  // S-12 writes databases into the user-data folder, so it gets one of its own.
  const userData = id === 'S-12' ? mkdtempSync(join(tmpdir(), 'miltiadis-s12-')) : undefined;
  if (userData !== undefined) flags.push(`--user-data-dir=${userData}`);
  if (process.platform === 'linux' && userInfo().uid === 0) flags.push('--no-sandbox');
  if (process.env['CI'] === 'true') flags.push('--enable-unsafe-swiftshader');
  const electronArgs = [
    ...flags,
    join(appDir, 'out', 'spike', 'main', 'index.js'),
    `--miltiadis-spike=${id}`,
    `--miltiadis-spike-out=${outFile}`,
  ];
  const needsDisplay =
    process.platform === 'linux' && (process.env['DISPLAY'] ?? '') === '' && hasXvfb();
  const electron = electronPath(appDir);
  const launched = needsDisplay
    ? run('xvfb-run', ['-a', electron, ...electronArgs], appDir, 180_000)
    : run(electron, electronArgs, appDir, 180_000);
  if (userData !== undefined) rmSync(userData, { recursive: true, force: true });
  if (!existsSync(outFile)) {
    throw new Error(
      `${id}: Electron wrote no result (exit ${String(launched.status)}):\n${launched.text.slice(-2000)}`,
    );
  }
  const output = JSON.parse(readFileSync(outFile, 'utf8')) as SpikeOutput;
  const page = output.page;
  const record: SpikeRecord = {
    id,
    title: TITLES[id],
    outcome: page?.outcome === 'pass' ? 'pass' : 'fail',
    measured: { ...(page?.measured ?? {}), ...output.extra },
    note: (page?.note ?? 'the page gave no result within 120 s').slice(0, 400),
  };
  return { record, versions: output.versions, log: launched.text };
}

/** Merges `record` into `docs/spikes/M0-spike-report.<system>.json` (created when absent) and returns its path. */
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
      electron: versions['electron'] ?? 'unknown',
      chromium: versions['chromium'] ?? 'unknown',
      node: versions['node'] ?? 'unknown',
      v8: versions['v8'] ?? 'unknown',
      sqlite: versions['sqlite'] ?? 'unknown',
    },
    spikes: [...others, record].sort((a, b) => a.id.localeCompare(b.id)),
  });
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, `${JSON.stringify(report, null, 2)}\n`);
  return file;
}
