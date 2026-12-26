/**
 * The child-process adapter of `GdalRunner`: one GDAL program for each call, without a shell, with a small
 * environment and a time limit (M1 plan 4.9, 11).
 *
 * @remarks
 * Owns: `createProcessRunner`, the environment of a GDAL program, the time limit, the cancel and the error of a
 * failed call.
 * Does not own: the port (`runner.ts`); which GDAL is used (the caller gives its bin folder, or leaves
 * it to `PATH`).
 * Runs in: Node 24 and 26 only, on Linux and Windows.
 *
 * SECURITY: arguments are an array and there is no shell. A program gets the variables of `INHERITED`
 * and `FIXED` and `PATH`, nothing else of this process, and every HTTP request of GDAL or PROJ is off
 * or sent to a port that answers nothing, so an input that names a remote file cannot reach it. An input that
 * names a file of this machine, or of a server that the system reaches as a folder, does open it: the files
 * that a planner chose may do that, those that another person's pack kept are looked at before
 * (`../from-files/from-pack.ts`).
 *
 * DETERMINISM: one thread in each program, C locale, UTC.
 */
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { err, ok, UserError } from '@miltiadis/domain';
import type { GdalProgram, GdalRunner } from './runner.ts';

/** What a GDAL install may need from the parent: its data folders, and the system's folders. */
const INHERITED = [
  'GDAL_DATA',
  'GDAL_DRIVER_PATH',
  'PROJ_DATA',
  'PROJ_LIB',
  'SystemRoot',
  'TEMP',
  'TMP',
  'TMPDIR',
] as const;

/** Set for every program. */
const FIXED = {
  LC_ALL: 'C',
  TZ: 'UTC',
  GDAL_NUM_THREADS: '1',
  // No `.aux.xml` file is written beside an input.
  GDAL_PAM_ENABLED: 'NO',
  PROJ_NETWORK: 'OFF',
  GDAL_HTTP_PROXY: 'http://127.0.0.1:0',
  GDAL_HTTPS_PROXY: 'http://127.0.0.1:0',
  // No settings file of the machine, and no Python named by an input.
  GDAL_CONFIG_FILE: '',
  GDAL_VRT_ENABLE_PYTHON: 'NO',
};

/**
 * Formats of the GDAL that ships (`ci/gdal-app/`) that come with its raw reader and that no planner has: old
 * products of single missions, and grids of datum shifts. A file that claims to be one is not read.
 */
const UNUSED_FORMATS =
  'DOQ1,DOQ2,MFF,MFF2,GSC,FAST,LAN,CPG,NDF,EIR,LCP,GTX,LOSLAS,NTv2,ACE2,SNODAS,KRO,ROI_PAC,RRASTER,BYN,NOAA_B,NSIDCbin,CPHD,PAux,GenBin,ISCE,ISG';

/** A photo of tens of gigabytes takes hours to cut into tiles; a planner can stop a build at any time. */
const DEFAULT_TIMEOUT_MS = 24 * 3_600_000;

/** `gdalinfo -json` and `ogrinfo -json` of large inputs stay far below this. */
const MAX_OUTPUT_BYTES = 64 * 1024 * 1024;

/** Windows starts no program with more than 32,767 letters behind it, quotes and escapes included. */
const MOST_LETTERS = 24_000;

/**
 * `args` as they are, or, when they are too long for the system, the name of a file in `folder` that holds
 * them, a line each. GDAL cannot take an empty one, or one with a line break, from a file.
 */
export function shortened(args: readonly string[], folder: () => string): readonly string[] {
  const letters = args.reduce((sum, arg) => sum + arg.length + 3, 0);
  if (letters <= MOST_LETTERS || args.some((arg) => arg === '' || /[\r\n]/.test(arg))) return args;
  const list = join(folder(), 'arguments.txt');
  const quoted = args.map((arg) => `"${arg.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"\n`);
  writeFileSync(list, quoted.join(''));
  return ['--optfile', list];
}

/** The lines of standard error that an error message carries. */
const ERROR_LINES = 20;

/** How a runner finds GDAL and what it gives it. */
export interface ProcessRunnerOptions {
  /** The folder of the GDAL programs; without it they are found on `PATH`. */
  readonly binDir?: string;
  /** The time limit of one program, in milliseconds. */
  readonly timeoutMs?: number;
  /** The date of the build in seconds since 1970, for tools that stamp their output. */
  readonly sourceDateEpoch?: number;
  /** Ends the programs that run, and every later one before it starts. */
  readonly signal?: AbortSignal;
  /** Asked when a program failed: whether a disk that it writes to is full. */
  readonly isDiskFull?: () => boolean;
  /** The environment of this process. */
  readonly env: Readonly<Record<string, string | undefined>>;
}

/** The environment of one GDAL program. */
function childEnvironment(options: ProcessRunnerOptions): Record<string, string> {
  const { binDir, env, sourceDateEpoch } = options;
  const child: Record<string, string> = {};
  for (const name of INHERITED) {
    const value = env[name];
    if (value !== undefined) child[name] = value;
  }
  // Windows loads the libraries of a program from `PATH`, and needs its own folder there.
  const system = env['SystemRoot'] === undefined ? [] : [join(env['SystemRoot'], 'System32')];
  child['PATH'] =
    binDir === undefined ? (env['PATH'] ?? '') : [resolve(binDir), ...system].join(delimiter);
  // A GDAL in a folder of its own (`ci/gdal.sh`, OSGeo4W) keeps its data beside its programs, and it
  // wins over a variable of another install.
  if (binDir !== undefined) {
    for (const [name, folder] of [
      ['GDAL_DATA', 'gdal'],
      ['PROJ_DATA', 'proj'],
    ] as const) {
      const data = resolve(binDir, '..', 'share', folder);
      if (existsSync(data)) child[name] = data;
    }
    // The GDAL that ships has its data in its own folder, and no plugins.
    const shipped = resolve(binDir, 'data');
    if (existsSync(shipped)) {
      child['GDAL_DATA'] = shipped;
      child['GDAL_DRIVER_PATH'] = 'disable';
      child['GDAL_SKIP'] = UNUSED_FORMATS;
      // Its PROJ has its data inside.
      delete child['PROJ_DATA'];
      delete child['PROJ_LIB'];
    }
  }
  if (sourceDateEpoch !== undefined) child['SOURCE_DATE_EPOCH'] = String(sourceDateEpoch);
  return { ...child, ...FIXED };
}

/** `env` for a program that does not know the formats `names` either. */
function withoutFormats(
  env: Readonly<Record<string, string>>,
  names: readonly string[],
): Record<string, string> {
  const { GDAL_SKIP: unused } = env;
  return { ...env, GDAL_SKIP: [...(unused === undefined ? [] : [unused]), ...names].join(',') };
}

/** A runner that starts the programs of one GDAL install. */
export function createProcessRunner(options: ProcessRunnerOptions): GdalRunner {
  const env = childEnvironment(options);
  const timeout = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const { binDir, signal } = options;
  // Never the folder that the application was started from: Windows also looks for libraries there.
  const cwd = binDir === undefined ? undefined : resolve(binDir);
  const command = (program: GdalProgram): string =>
    cwd === undefined ? program : join(cwd, program);
  return {
    run: (program, args, without = []) =>
      new Promise((done) => {
        let folder: string | null = null;
        const short = shortened(args, () => (folder = mkdtempSync(join(tmpdir(), 'gdal-'))));
        execFile(
          command(program),
          [...short],
          {
            env: without.length === 0 ? env : withoutFormats(env, without),
            timeout,
            killSignal: 'SIGKILL',
            maxBuffer: MAX_OUTPUT_BYTES,
            windowsHide: true,
            ...(cwd === undefined ? {} : { cwd }),
            ...(signal === undefined ? {} : { signal }),
          },
          (error, stdout, stderr) => {
            if (folder !== null) rmSync(folder, { recursive: true, force: true });
            if (error === null) {
              done(ok({ stdout, stderr }));
              return;
            }
            if (signal?.aborted === true) {
              const message = `${program} was stopped`;
              done(err(new UserError('pack.cancelled', { message, cause: error })));
              return;
            }
            if (error.code === 'ENOENT') {
              const message = `cannot start ${program}: name the bin folder of a GDAL install`;
              done(err(new UserError('pack.gdal-missing', { message, data: { program } })));
              return;
            }
            const isTimeout = error.killed === true && typeof error.code !== 'string';
            const said = stderr.trim().split('\n').slice(-ERROR_LINES).join('\n');
            const message = isTimeout
              ? `${program} did not end within ${String(timeout)} ms`
              : `${program} failed (${String(error.code ?? error.signal)})\n${said}`;
            // Asked at once: what is cleaned away after a failure makes room again.
            const isFull = !isTimeout && options.isDiskFull?.() === true;
            const failure = isFull ? 'pack.no-space' : 'pack.gdal-failed';
            const code = isTimeout ? 'pack.gdal-timeout' : failure;
            done(err(new UserError(code, { message, data: { program }, cause: error })));
          },
        );
      }),
  };
}
