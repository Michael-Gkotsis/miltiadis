/**
 * `pnpm tools release:smoke`: starts a release artefact as a planner would, waits until the empty map
 * has drawn its first frame, and quits it (M0 plan 10.8).
 *
 * @remarks
 * Owns: the launch with a throw-away user-data folder, the wait for the `READY` line, the clean quit
 * and the reading of the output for what must not be there. The cold-start benchmark
 * (`../bench/cases/launch.bench.ts`) and the offline test (`../offline/zero-request.ts`) start the
 * application through `startOnce` too.
 * Does not own: what the package holds (`check-fuses.ts`), the flags of a build machine (`launch.ts`)
 * or the journeys (Playwright, M00-T18).
 * Runs in: Node 24 and 26 only.
 *
 * No automation is attached: the release fuses refuse it. `--enable-logging` puts the renderer's
 * console on standard error, where a policy violation or an uncaught error shows. Quitting is what a
 * system asks of the application: `SIGTERM` on Linux, a close request (`taskkill` without `/f`) on
 * Windows.
 *
 * On Linux the user configuration folder is redirected, so the application makes its own user-data
 * folder there and its name is checked too. Windows does not follow such a variable; the folder is
 * given with `--user-data-dir`. Neither run touches the real one.
 */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { openArtefact, type Artefact } from './artefact.ts';
import { packagedManifest } from './check-fuses.ts';
import { launchFlags, withDisplay } from './launch.ts';

/** How long the first map frame may take, and then the quit. */
const READY_MS = 60_000;
const QUIT_MS = 30_000;
/** How long the application runs on after `READY`, so that late errors are printed. */
const SETTLE_MS = 2000;

/** Lines of the output that fail the smoke start, each with what it shows. */
const FORBIDDEN: readonly (readonly [RegExp, string])[] = [
  [/Content Security Policy|csp\.violation/i, 'a policy violation'],
  [/Uncaught|Unhandled|JavaScript error occurred|error\.uncaught/, 'an uncaught error'],
  [/^(net\.blocked|protocol\.rejected|ipc\.rejected)\b/, 'a refusal by the application'],
  [/^diagnostics\.(write-failed|refused)\b/, 'a record missing from the diagnostics log'],
  [/^build\.manifest-invalid/, 'no valid build manifest'],
  [/^storage\.rebuilt|^storage\.\w+ .*ok=false/, 'a storage failure'],
  [/Error occurred in handler for /, 'a failed channel'],
];

/** What can start the artefact: the executable, or the AppImage itself. */
function command(artefact: Artefact, flags: readonly string[]): [string, string[]] {
  if (artefact.appImage === undefined) return [artefact.executable, [...flags]];
  const fuse =
    existsSync('/dev/fuse') &&
    ['fusermount3', 'fusermount'].some(
      (name) => spawnSync(name, ['--version']).error === undefined,
    );
  return [artefact.appImage, [...(fuse ? [] : ['--appimage-extract-and-run']), ...flags]];
}

/** The application's main process among the processes of the group that the launch made (Linux). */
function mainProcess(group: number, executable: string): number | undefined {
  for (const entry of readdirSync('/proc')) {
    if (!/^\d+$/.test(entry)) continue;
    try {
      const stat = readFileSync(`/proc/${entry}/stat`, 'utf8');
      // Fields after the name in parentheses: state, parent, process group.
      if (Number(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[2]) !== group) continue;
      const line = readFileSync(`/proc/${entry}/cmdline`, 'utf8');
      const program = line.split('\0')[0] ?? '';
      if (basename(program) === executable && !line.includes('--type=')) return Number(entry);
    } catch {
      // the process ended while the folder was read
    }
  }
  return undefined;
}

/** Asks the application to quit, as the system would. */
function askToQuit(child: ChildProcess, artefact: Artefact): boolean {
  if (child.pid === undefined) return false;
  if (process.platform === 'win32') {
    return spawnSync('taskkill', ['/pid', String(child.pid)]).status === 0;
  }
  const pid = mainProcess(child.pid, basename(artefact.executable));
  if (pid === undefined) return false;
  process.kill(pid, 'SIGTERM');
  return true;
}

/** Ends everything that the launch started. */
function kill(child: ChildProcess): void {
  if (child.pid === undefined || child.exitCode !== null) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f']);
  else process.kill(-child.pid, 'SIGKILL');
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Waits until `done` is true or `ms` pass; returns whether it became true. */
async function until(done: () => boolean, ms: number): Promise<boolean> {
  const deadline = Date.now() + ms;
  while (!done() && Date.now() < deadline) await sleep(100);
  return done();
}

/** What a smoke start saw. */
interface Run {
  readonly problems: readonly string[];
  readonly readyMs: string | undefined;
  readonly output: string;
  /** The user-data folder of the start, below the temporary folder that the caller gave. */
  readonly userData: string;
}

/** What a start may differ in. */
export interface StartOptions {
  /** Further switches of the application. */
  readonly flags?: readonly string[];
  /** A command that runs the whole start, such as a network namespace: it gets the start as arguments. */
  readonly wrapper?: readonly [string, ...string[]];
  /** Runs once `READY` is printed, while the application is up. A rejection fails the start. */
  readonly ready?: (userData: string) => Promise<void> | void;
  /** How long the application then runs on before it is asked to quit. */
  readonly settleMs?: number;
}

/** Starts the artefact once with a new profile in `temporary`, waits for `READY` and quits it. */
export async function startOnce(
  artefact: Artefact,
  temporary: string,
  options: StartOptions = {},
): Promise<Run> {
  const linux = process.platform === 'linux';
  const userData = linux ? join(temporary, 'config', 'Miltiadis') : join(temporary, 'user-data');
  const softwareGl = process.env['CI'] === 'true' || (linux && !existsSync('/dev/dri'));
  const flags = [
    ...launchFlags(softwareGl),
    '--enable-logging',
    ...(linux ? [] : [`--user-data-dir=${userData}`]),
    ...(options.flags ?? []),
  ];
  const start = withDisplay(...command(artefact, flags));
  const [wrapper, ...wrapping] = options.wrapper ?? [];
  const [file, args] =
    wrapper === undefined ? start : [wrapper, [...wrapping, start[0], ...start[1]]];
  const child = spawn(file, args, {
    detached: linux,
    env: {
      ...process.env,
      XDG_CONFIG_HOME: join(temporary, 'config'),
      XDG_CACHE_HOME: join(temporary, 'cache'),
      TMPDIR: temporary,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  let ended: string | undefined;
  for (const stream of [child.stdout, child.stderr]) {
    stream.setEncoding('utf8');
    stream.on('data', (text: string) => (output += text));
  }
  child.on('error', (error) => (ended = error.message));
  child.on('close', (code, signal) => (ended ??= signal ?? `status ${String(code)}`));

  const problems: string[] = [];
  const ready = (): string | undefined => /^READY (\d+)\r?$/m.exec(output)?.[1];
  try {
    await until(() => ready() !== undefined || ended !== undefined, READY_MS);
    if (ready() === undefined) {
      problems.push(
        ended === undefined
          ? `no READY line within ${String(READY_MS / 1000)} s`
          : `ended with ${ended} before READY`,
      );
    } else {
      try {
        await options.ready?.(userData);
      } catch (error) {
        problems.push(error instanceof Error ? error.message : String(error));
      }
      await sleep(options.settleMs ?? SETTLE_MS);
      if (ended === undefined && !askToQuit(child, artefact)) {
        problems.push('the application could not be asked to quit');
      }
      if (!(await until(() => ended !== undefined, QUIT_MS))) {
        problems.push(`did not quit within ${String(QUIT_MS / 1000)} s`);
      } else if (ended !== 'status 0') {
        problems.push(`ended with ${String(ended)}, not status 0`);
      }
      if (!existsSync(join(userData, 'catalogue'))) {
        problems.push(`no catalogue under ${userData}: not the user-data folder that was expected`);
      }
    }
  } finally {
    kill(child);
  }
  for (const line of output.split(/\r?\n/)) {
    const found = FORBIDDEN.find(([pattern]) => pattern.test(line));
    if (found !== undefined) problems.push(`${found[1]}: ${line}`);
  }
  return { problems, readyMs: ready(), output, userData };
}

/**
 * Runs the command.
 *
 * @param args - `<release artefact>`: an unpacked folder or an AppImage.
 * @returns Lines to print and the exit status.
 */
export async function runSmoke(
  args: readonly string[],
): Promise<{ output: string[]; status: number }> {
  const [path] = args;
  if (path === undefined || args.length !== 1) {
    throw new Error('release:smoke <release artefact>');
  }
  const artefact = openArtefact(path);
  const temporary = realpathSync.native(mkdtempSync(join(tmpdir(), 'miltiadis-smoke-')));
  try {
    const { flavour } = packagedManifest(artefact.folder);
    if (flavour !== 'release') {
      throw new Error(`release:smoke: ${path} is the ${flavour} flavour, not a release`);
    }
    const run = await startOnce(artefact, temporary);
    if (run.problems.length === 0) {
      return {
        output: [`release:smoke: ok, READY ${String(run.readyMs)}, quit with status 0: ${path}`],
        status: 0,
      };
    }
    return {
      output: [
        ...run.problems.map((problem) => `release:smoke: ${problem}`),
        'release:smoke: the end of the output:',
        run.output.slice(-4000),
      ],
      status: 1,
    };
  } finally {
    // Chromium's child processes may still be writing for a moment after the main process has ended.
    rmSync(temporary, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    artefact.close();
  }
}
