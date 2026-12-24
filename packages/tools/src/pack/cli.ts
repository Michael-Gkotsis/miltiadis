/**
 * `pnpm tools pack <command>`: the command line of the terrain pack builder (M1 plan 7.x; M2 plan 13.3).
 *
 * @remarks
 * Owns: the arguments, which GDAL a build starts, the work folder and the exit status.
 * Does not own: what a command does (`pipeline.ts`, `verify.ts`, `build-area.ts`,
 * `synth-inputs.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * Exit status: 0 done; 1 a step or a check failed; 2 the arguments or the build configuration are wrong.
 *
 * The GDAL of a build is the one of `--gdal-bin`, else of `MILTIADIS_GDAL_BIN`, else the programs on
 * `PATH`. A relative path is taken from the folder the command was typed in.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { DataError } from '@miltiadis/domain';
import { buildArea, checkAreas } from './build-area.ts';
import { parsePackBuildConfig } from './config.ts';
import { datacard } from './datacard.ts';
import { createProcessRunner } from './gdal/process-runner.ts';
import { dumpGrid } from './grid/read-layer.ts';
import { synthGrid } from './grid/synth-ground.ts';
import type { GridLayerFile } from './grid/write-layer.ts';
import { buildGrid, buildPack } from './pipeline.ts';
import { analyticInputs } from './synth-analytic.ts';
import { synthInputs } from './synth-inputs.ts';
import { readManifestOf, verifyPack } from './verify.ts';

const USAGE = [
  'usage: pnpm tools pack build --config <file> --out <folder> [--work <dir>] [--keep-work] [--gdal-bin <dir>]',
  '       pnpm tools pack grid, with the options of build: only the grid files, no pack',
  '       pnpm tools pack verify <pack>',
  '       pnpm tools pack dump-grid <grid file> [--tile L/x/y]',
  '       pnpm tools pack info <pack>',
  '       pnpm tools pack area --check <areas file> <area>...',
  '       pnpm tools pack area <areas file> <data folder> <area> <GDAL bin folder> <out folder>',
  '       pnpm tools pack synth-inputs --seed <n> --out <dir>',
  '       pnpm tools pack synth-inputs --analytic --out <dir>',
  '       pnpm tools pack synth-grid --seed <n> --cells <multiple of 512> --out <dir>',
];

/** Lines to print and the exit status. */
export interface CommandResult {
  readonly output: readonly string[];
  readonly status: number;
}

const usage = (why: string): CommandResult => ({ output: [why, ...USAGE], status: 2 });

/** A path as the person typed it: `pnpm` starts the command at the root of the repository. */
const typed = (path: string): string => resolve(process.env['INIT_CWD'] ?? process.cwd(), path);

const gridLine = (command: string, { path, bytes, contentHash }: GridLayerFile): string =>
  `${command}: ${path}, ${String(bytes)} bytes, content hash ${contentHash}`;

async function build(
  args: readonly string[],
  what: 'pack' | 'grid' = 'pack',
): Promise<CommandResult> {
  const { values } = parseArgs({
    args: [...args],
    options: {
      config: { type: 'string' },
      out: { type: 'string' },
      work: { type: 'string' },
      'keep-work': { type: 'boolean' },
      'gdal-bin': { type: 'string' },
    },
  });
  if (values.config === undefined || values.out === undefined) {
    return usage('pack build: --config and --out are required');
  }
  const file = typed(values.config);
  if (!existsSync(file)) return usage(`pack build: no such file: ${values.config}`);
  const config = parsePackBuildConfig(readFileSync(file, 'utf8'), dirname(file));
  if (!config.ok) {
    return { output: [`pack build: ${config.error.code}: ${config.error.message}`], status: 2 };
  }
  const named = values['gdal-bin'] ?? process.env['MILTIADIS_GDAL_BIN'];
  const binDir = named === undefined ? {} : { binDir: typed(named) };
  const runner = createProcessRunner({
    ...binDir,
    env: process.env,
    sourceDateEpoch: Date.parse(`${config.value.builtOn}T00:00:00Z`) / 1000,
  });
  const workDir =
    values.work === undefined ? mkdtempSync(join(tmpdir(), 'pack-work-')) : typed(values.work);
  const context = {
    runner,
    workDir,
    outDir: typed(values.out),
    onStep: (name: string): void => {
      console.log(`pack build: ${name}`);
    },
  };
  try {
    if (what === 'grid') {
      const made = await buildGrid(config.value, context);
      if (!made.ok) {
        return { output: [`pack grid: ${made.error.code}: ${made.error.message}`], status: 1 };
      }
      if (made.value === null) return usage('pack grid: the configuration has no grid block');
      return {
        output: made.value.layers.map((file) => gridLine('pack grid', file)),
        status: 0,
      };
    }
    const built = await buildPack(config.value, context);
    if (!built.ok) {
      return { output: [`pack build: ${built.error.code}: ${built.error.message}`], status: 1 };
    }
    const { manifest, warnings } = built.value;
    return {
      output: [
        ...warnings.map((warning) => `pack build: warning: ${warning}`),
        `pack build: ok, ${typed(values.out)}, content hash ${manifest.contentHash}`,
      ],
      status: 0,
    };
  } finally {
    if (values['keep-work'] === true) console.log(`pack build: work files in ${workDir}`);
    // A folder that the person named is theirs: only the temporary one is removed.
    else if (values.work === undefined) rmSync(workDir, { recursive: true, force: true });
  }
}

async function verify(args: readonly string[]): Promise<CommandResult> {
  const [folder, ...rest] = args;
  if (folder === undefined || rest.length > 0) return usage('pack verify: name one pack folder');
  const { problems, warnings, manifest } = await verifyPack(typed(folder));
  const lines = warnings.map((warning) => `pack verify: warning: ${warning}`);
  if (problems.length > 0) {
    return {
      output: [...lines, ...problems.map((problem) => `pack verify: FAILED: ${problem}`)],
      status: 1,
    };
  }
  const hash = manifest?.contentHash ?? '';
  return { output: [...lines, `pack verify: ok, content hash ${hash}`], status: 0 };
}

async function dump(args: readonly string[]): Promise<CommandResult> {
  const { values, positionals } = parseArgs({
    args: [...args],
    options: { tile: { type: 'string' } },
    allowPositionals: true,
  });
  const [file, ...rest] = positionals;
  if (file === undefined || rest.length > 0) return usage('pack dump-grid: name one grid file');
  if (!existsSync(typed(file))) return usage(`pack dump-grid: no such file: ${file}`);
  try {
    return { output: await dumpGrid(typed(file), values.tile), status: 0 };
  } catch (error) {
    if (!(error instanceof DataError)) throw error;
    return { output: [`pack dump-grid: FAILED: ${error.code} ${error.field ?? ''}`], status: 1 };
  }
}

function info(args: readonly string[]): CommandResult {
  const [folder, ...rest] = args;
  if (folder === undefined || rest.length > 0) return usage('pack info: name one pack folder');
  const manifest = readManifestOf(typed(folder));
  if (typeof manifest === 'string') {
    return { output: [`pack info: FAILED: ${manifest}`], status: 1 };
  }
  return { output: [datacard(manifest)], status: 0 };
}

function synth(args: readonly string[]): CommandResult {
  const { values } = parseArgs({
    args: [...args],
    options: {
      seed: { type: 'string' },
      analytic: { type: 'boolean' },
      out: { type: 'string' },
    },
  });
  if (values.analytic === true && values.seed === undefined && values.out !== undefined) {
    const config = analyticInputs(typed(values.out));
    return { output: [`pack synth-inputs: ok, configuration ${config}`], status: 0 };
  }
  const seed = Number(values.seed);
  if (values.seed === undefined || !Number.isInteger(seed) || values.out === undefined) {
    return usage('pack synth-inputs: --out, and --seed <whole number> or --analytic, are required');
  }
  const config = synthInputs(seed, typed(values.out));
  return { output: [`pack synth-inputs: ok, configuration ${config}`], status: 0 };
}

async function synthetic(args: readonly string[]): Promise<CommandResult> {
  const { values } = parseArgs({
    args: [...args],
    options: { seed: { type: 'string' }, cells: { type: 'string' }, out: { type: 'string' } },
  });
  const [seed, cells] = [Number(values.seed), Number(values.cells)];
  const isRight = Number.isInteger(seed) && cells > 0 && cells <= 50_688 && cells % 512 === 0;
  if (!isRight || values.out === undefined) {
    return usage('pack synth-grid: --seed, --cells (a multiple of 512) and --out are required');
  }
  const files = await synthGrid(seed, cells, typed(values.out));
  return { output: files.map((file) => gridLine('pack synth-grid', file)), status: 0 };
}

async function area(args: readonly string[]): Promise<CommandResult> {
  if (args[0] === '--check') {
    const [, file, ...ids] = args;
    if (file === undefined || ids.length === 0) return usage('pack area: name a file and an area');
    checkAreas(typed(file), ids);
    return { output: [], status: 0 };
  }
  const [file, data, id, bin, out, ...rest] = args;
  if (!file || !data || !id || !bin || !out || rest.length > 0) {
    return usage('pack area: it takes five arguments');
  }
  await buildArea({ file: typed(file), data: typed(data), id, bin: typed(bin), out: typed(out) });
  return { output: [], status: 0 };
}

/** Runs `pnpm tools pack <command> ...`. */
export async function runPack(args: readonly string[]): Promise<CommandResult> {
  const [command, ...rest] = args;
  try {
    if (command === 'build') return await build(rest);
    if (command === 'grid') return await build(rest, 'grid');
    if (command === 'dump-grid') return await dump(rest);
    if (command === 'verify') return await verify(rest);
    if (command === 'info') return info(rest);
    if (command === 'area') return await area(rest);
    if (command === 'synth-grid') return await synthetic(rest);
    if (command === 'synth-inputs') return synth(rest);
  } catch (error) {
    // `parseArgs` refuses an option it does not know.
    if (error instanceof TypeError && 'code' in error) return usage(`pack: ${error.message}`);
    throw error;
  }
  return usage(command === undefined ? 'pack: name a command' : `pack: no command ${command}`);
}
