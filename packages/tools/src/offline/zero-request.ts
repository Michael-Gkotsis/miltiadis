/**
 * `pnpm tools offline <release artefact> [--netns] [--pack <folder>]`: the release application is
 * watched from outside and must make no request of any kind (M0 plan 10.6; M1 plan 11; spike S-18;
 * STD-SEC-04).
 *
 * @remarks
 * Owns: the control start, the session with the network log (a terrain pack opened, the scripted
 * camera path played over it, then 60 s at rest), the start without a network (Linux, `--netns`,
 * `linux-netns.sh`), the firewall audit around the session (Windows, `windows-audit.ps1`), the count
 * of `net.blocked` records and the S-18 record of the spike report.
 * Does not own: what a finding in a log is (`netlog-scan.ts`), how the application is started and quit
 * (`../release/smoke.ts`), the probe and the two dialogs, which the release flavour takes no automation
 * for and the journeys therefore observe (`journeys.ts`), or the static half (`static-checks.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * The control shows two things: that the log of this build records what the application's own filter
 * never sees, and that the lock-down below that filter holds (`packages/app/src/main/security/`). The release is
 * started with `--remote-debugging-port=0` and its page is made to prefetch a name and to ask STUN and
 * TURN servers. The log must hold the attempted resolution, and no socket that leaves the machine.
 * Before the lock-down had its switches, the same page sent datagrams and DNS queries. The addresses are
 * reserved for documentation and tests (RFC 5737, RFC 6761).
 *
 * The pack is the committed fixture unless `--pack` names one, such as the public sample pack of the
 * exit check. A release takes no automation that could choose a folder in main's dialog, so a first
 * start makes the catalogue, the pack's folder is written into it as a library folder
 * (`app/e2e/fixtures/seed-library.ts`), and the session then presses the pack's "Open" in the dialog
 * through the debugger, as the control does its requests. The camera path is that of the performance scenarios, loaded as a bench run loads them.
 *
 * The S-18 record is written only where all three layers ran: with `--netns` on Linux, and on Windows,
 * where the audit always runs and needs administrator rights.
 */
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { openArtefact } from '../release/artefact.ts';
import { packagedManifest } from '../release/check-fuses.ts';
import { startOnce } from '../release/smoke.ts';
import { writeSpikeRecord } from '../spikes/electron-spike.ts';
import type { SpikeRecord } from '../spikes/s08.ts';
import { scanNetLog, traceNetLog } from './netlog-scan.ts';

/** How long the watched session rests once the camera path has played. */
const SESSION_MS = 60_000;
/** How long the control's requests get before the application is asked to quit. */
const CONTROL_MS = 3000;
/** How long the page may take to answer the control, and to open a pack and play the camera path. */
const ANSWER_MS = 20_000;
const WALK_MS = 180_000;
/** The pack of the session when none is named, from the repository's root. */
const FIXTURE_PACK = 'packages/app/e2e/fixtures/packs/fixture-tiny.tpack';

/** A name that no resolver knows and a documentation address that nothing answers. */
const CONTROL_HOST = 'miltiadis-offline-control.invalid';
const CONTROL_ADDRESS = '192.0.2.1';

/**
 * What the control's attempts leave in the log when they are stopped: a name that the application's
 * resolver rule turned into one without an address, and the socket with which Chromium's resolver
 * then asks the system for an IPv6 route. That one is connected and sends nothing.
 */
const STOPPED = [
  /^a resolution of the host ([a-z]+:\/\/)?~notfound$/,
  /^a UDP socket to \[2001:4860:4860::8888\]:\d+, nothing sent$/,
] as const;

/** What the control has the page do: none of it passes `webRequest` or the content policy. */
const CONTROL_REQUESTS = `(async () => {
  const link = document.createElement('link');
  link.rel = 'dns-prefetch';
  link.href = '//${CONTROL_HOST}';
  document.head.append(link);
  const turn = 'turn:${CONTROL_ADDRESS}:3478?transport=tcp';
  const peer = new RTCPeerConnection({
    iceServers: [{ urls: 'stun:${CONTROL_ADDRESS}:3478' }, { urls: turn, username: 'a', credential: 'b' }],
  });
  peer.createDataChannel('control');
  await peer.setLocalDescription(await peer.createOffer());
})()`;

const NETNS = join(import.meta.dirname, 'linux-netns.sh');
const AUDIT = join(import.meta.dirname, 'windows-audit.ps1');

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const logFlag = (file: string): string => `--log-net-log=${file}`;

const readLog = (file: string): string => (existsSync(file) ? readFileSync(file, 'utf8') : '');

/**
 * Has the one page of the running application evaluate `expression` through its debugger, waits for
 * the promise it gives and answers its value.
 *
 * @throws when the page does not answer within `limitMs`, or the expression throws there.
 */
async function inPage(userData: string, expression: string, limitMs: number): Promise<unknown> {
  const [port = ''] = readFileSync(join(userData, 'DevToolsActivePort'), 'utf8').split('\n');
  const signal = AbortSignal.timeout(limitMs);
  const list = await fetch(`http://127.0.0.1:${port}/json/list`, { signal });
  const targets = (await list.json()) as { type: string; webSocketDebuggerUrl: string }[];
  const page = targets.find((target) => target.type === 'page');
  if (page === undefined) throw new Error('offline: the debugger lists no page');
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  try {
    const answer = await new Promise<string>((done, reject) => {
      const fail = (): void => {
        reject(new Error('offline: the debugger did not answer'));
      };
      signal.addEventListener('abort', fail);
      socket.addEventListener('error', fail);
      socket.addEventListener('open', () => {
        const params = { expression, awaitPromise: true, returnByValue: true };
        socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params }));
      });
      socket.addEventListener('message', ({ data }) => {
        done(String(data));
      });
    });
    if (answer.includes('exceptionDetails')) throw new Error(`offline: the page threw: ${answer}`);
    const { result } = JSON.parse(answer) as { result?: { result?: { value?: unknown } } };
    return result?.result?.value;
  } finally {
    socket.close();
  }
}

/** What the session needs of the pack it opens. */
interface SessionPack {
  readonly folder: string;
  readonly name: string;
  /** The middle of the pack, round which the camera path is played. */
  readonly latDeg: number;
  readonly lonDeg: number;
}

function sessionPack(folder: string): SessionPack {
  const { name, extentE7 } = JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8')) as {
    name: string;
    extentE7: Record<'minLatE7' | 'maxLatE7' | 'minLonE7' | 'maxLonE7', number>;
  };
  const { minLatE7, maxLatE7, minLonE7, maxLonE7 } = extentE7;
  const latDeg = (minLatE7 + maxLatE7) / 2e7;
  return { folder: realpathSync.native(folder), name, latDeg, lonDeg: (minLonE7 + maxLonE7) / 2e7 };
}

/**
 * Writes the pack's folder into the library of the profile that a first start has made, in a process
 * of its own and with the application's own database code.
 */
function seedLibrary(root: string, userData: string, { folder }: SessionPack): void {
  const seed = join(root, 'packages/app/e2e/fixtures/seed-library.ts');
  const run = spawnSync(process.execPath, [seed, userData, folder], { encoding: 'utf8' });
  if (run.status !== 0) {
    throw new Error(`offline: the pack was not added to the library: ${run.stderr}`);
  }
}

/**
 * What the page does in the session: it presses "Open" of the pack in the dialog, loads the
 * performance scenarios and plays the camera path `M1-pan-zoom` (M1 plan 5.5), so that tiles, labels
 * and glyphs are all drawn. It answers the number of frames drawn on the way.
 */
const walk = ({ name, latDeg, lonDeg }: SessionPack): string => `(async () => {
  const until = (find) => new Promise((resolve) => {
    const look = () => {
      const found = find();
      if (found) resolve(found);
      else setTimeout(look, 100);
    };
    look();
  });
  const open = await until(() => [...document.querySelectorAll('button[aria-label]')].find(
    (button) => button.getAttribute('aria-label') === ${JSON.stringify(`Open ${name}`)} && !button.disabled));
  open.click();
  await until(() => document.querySelector('[role="dialog"]') === null);
  const script = document.createElement('script');
  script.type = 'module';
  script.src = 'app://bundle/assets/perf-scenarios.js';
  document.head.append(script);
  const scenarios = await until(() => window.perfScenarios);
  await scenarios.untilQuiet(1000, 30000);
  const { intervalsMs } = await scenarios.playPanZoom(${String(latDeg)}, ${String(lonDeg)});
  return intervalsMs.length;
})()`;

/** The lines of the diagnostics log under `userData` that record a cancelled request. */
function blockedRecords(userData: string): { records: number; problem: string[] } {
  const folder = join(userData, 'diagnostics');
  if (!existsSync(folder)) return { records: 0, problem: [`no diagnostics log under ${userData}`] };
  const records = readdirSync(folder)
    .flatMap((name) => readFileSync(join(folder, name), 'utf8').split('\n'))
    .filter((line) => line.includes('"event":"net.blocked"')).length;
  return {
    records,
    problem: records === 0 ? [] : [`${String(records)} net.blocked in the diagnostics log`],
  };
}

/** One event of the Windows security log, as `windows-audit.ps1` writes it. */
interface AuditEvent {
  readonly id: number;
  readonly application: string | null;
  readonly direction: string | null;
  readonly address: string | null;
  readonly port: string | null;
}

/** The outbound direction, as the event's data says it. */
const OUTBOUND = '%%14593';

/** Runs one phase of the audit script and returns what it printed. */
function audit(phase: 'Begin' | 'End', state: string, programs: readonly string[] = []): string {
  const [application = '', control = ''] = programs;
  const result = spawnSync(
    'powershell.exe',
    [
      ...['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', AUDIT],
      ...['-Phase', phase, '-State', state],
      ...(phase === 'Begin' ? ['-Application', application, '-Control', control] : []),
    ],
    { encoding: 'utf8', timeout: 180_000, maxBuffer: 64 * 1024 * 1024 },
  );
  if (result.status !== 0) {
    throw new Error(`offline: the audit (${phase}) failed:\n${result.stdout}${result.stderr}`);
  }
  return result.stdout;
}

/** Runs `session` under the firewall audit of `executable` and returns what was blocked. */
async function underAudit(
  executable: string,
  state: string,
  session: () => Promise<void>,
): Promise<{ blocked: number; control: number; problems: string[] }> {
  mkdirSync(state);
  const control = join(state, 'miltiadis-audit-control.exe');
  copyFileSync(join(process.env['SystemRoot'] ?? 'C:\\Windows', 'System32', 'curl.exe'), control);
  let printed: string;
  try {
    audit('Begin', state, [executable, control]);
    await session();
    spawnSync(control, ['--silent', '--max-time', '5', `http://${CONTROL_ADDRESS}/`]);
    // The security log is written a moment after the event.
    await pause(5000);
  } finally {
    printed = audit('End', state);
  }
  // The log names a program by its device path, which shares everything after the drive letter.
  const events = printed
    .split('\n')
    .filter((line) => line.startsWith('{'))
    .map((line) => JSON.parse(line) as AuditEvent)
    .filter((event) => event.direction === OUTBOUND);
  const of = (program: string): AuditEvent[] =>
    events.filter((event) =>
      (event.application ?? '').toLowerCase().endsWith(program.slice(2).toLowerCase()),
    );
  const blocked = of(executable);
  const seen = of(control).length;
  const problems = blocked.map(
    (event) =>
      `the audit blocked the application: ${String(event.address)}:${String(event.port)} (event ${String(event.id)})`,
  );
  if (seen === 0) {
    problems.push(
      "the audit's control program is not in the security log: the audit proves nothing",
    );
  }
  return { blocked: blocked.length, control: seen, problems: [...new Set(problems)] };
}

const problemsOf = (part: string, problems: readonly string[]): string[] =>
  problems.map((problem) => `${part}: ${problem}`);

/**
 * Runs the observation.
 *
 * @param root - The repository, whose spike report gets the S-18 record.
 * @param args - `<release artefact> [--netns] [--pack <folder>]`: an unpacked folder or an AppImage;
 * `--netns` also starts it in a network namespace without a network (Linux, as root); `--pack` names
 * the terrain pack folder of the session.
 * @returns Lines to print and the exit status.
 */
export async function runZeroRequest(
  root: string,
  args: readonly string[],
): Promise<{ output: string[]; status: number }> {
  const netns = args.includes('--netns');
  const given = args.filter((arg) => arg !== '--netns');
  const at = given.indexOf('--pack');
  const named = at === -1 ? undefined : given.splice(at, 2)[1];
  const [path, ...rest] = given;
  const isWrong = at !== -1 && named === undefined;
  if (path === undefined || path.startsWith('--') || rest.length > 0 || isWrong) {
    throw new Error('offline <release artefact> [--netns] [--pack <folder>], or offline --static');
  }
  const pack = sessionPack(named === undefined ? join(root, FIXTURE_PACK) : resolve(named));
  const windows = process.platform === 'win32';
  if (netns && process.platform !== 'linux') throw new Error('offline: --netns is for Linux');

  const artefact = openArtefact(path);
  const temporary = realpathSync.native(mkdtempSync(join(tmpdir(), 'miltiadis-offline-')));
  const folder = (name: string): string => {
    mkdirSync(join(temporary, name));
    return join(temporary, name);
  };
  try {
    const { flavour } = packagedManifest(artefact.folder);
    if (flavour !== 'release') {
      throw new Error(`offline: ${path} is the ${flavour} flavour, not a release`);
    }
    const output: string[] = [];

    // The control first: a log that records nothing would pass everything.
    const controlLog = join(temporary, 'control.json');
    const control = await startOnce(artefact, folder('control'), {
      flags: [logFlag(controlLog), '--remote-debugging-port=0'],
      ready: async (userData) => {
        await inPage(userData, CONTROL_REQUESTS, ANSWER_MS);
        await pause(CONTROL_MS);
      },
    });
    const attempted = scanNetLog(readLog(controlLog)).findings;
    const problems = problemsOf('control', control.problems);
    const recorded = attempted.some((finding) => STOPPED[0].test(finding));
    if (!recorded) {
      problems.push(
        `control: the network log did not record the planted requests; it holds: ${attempted.join('; ') || 'no finding'}`,
      );
    }
    const left = attempted.filter((finding) => !STOPPED.some((stopped) => stopped.test(finding)));
    problems.push(
      ...left.map((finding) => `control: the lock-down let a planted request out: ${finding}`),
    );
    const addresses = left.flatMap((finding) => /a socket to (\S+)/.exec(finding)?.[1] ?? []);
    if (addresses.length > 0) {
      const trace = traceNetLog(readLog(controlLog), addresses).slice(0, 40);
      output.push(...trace.map((line) => `offline: control: ${line.slice(0, 300)}`));
    }
    output.push(
      `offline: control: planted requests recorded: ${String(recorded)}, let out: ${String(left.length)}`,
    );

    // The session, and beside it on Linux the start without a network.
    const sessionLog = join(temporary, 'session.json');
    const sessionFolder = folder('session');
    const first = await startOnce(artefact, sessionFolder);
    problems.push(...problemsOf('first start', first.problems));
    seedLibrary(root, first.userData, pack);
    let frames = 0;
    let namespace: ReturnType<typeof startOnce> | undefined;
    let session: Awaited<ReturnType<typeof startOnce>> | undefined;
    const run = async (): Promise<void> => {
      session = await startOnce(artefact, sessionFolder, {
        flags: [logFlag(sessionLog), '--remote-debugging-port=0'],
        settleMs: SESSION_MS,
        ready: async (userData) => {
          // Started now, so that the two find their displays one after the other.
          if (netns) {
            namespace = startOnce(artefact, folder('namespace'), { wrapper: ['bash', NETNS] });
          }
          frames = Number(await inPage(userData, walk(pack), WALK_MS));
        },
      });
    };
    const audited = windows
      ? await underAudit(realpathSync.native(artefact.executable), join(temporary, 'audit'), run)
      : (await run(), undefined);
    if (session === undefined) throw new Error('offline: the session did not run');

    const log = scanNetLog(readLog(sessionLog));
    const blocked = blockedRecords(session.userData);
    problems.push(
      ...problemsOf('session', [...session.problems, ...log.findings, ...blocked.problem]),
      ...(audited?.problems ?? []),
    );
    if (!(frames > 0)) problems.push('session: the camera path drew no frame over the pack');
    output.push(
      `offline: session with the pack "${pack.name}": ${String(frames)} frames of the camera path, then ${String(SESSION_MS / 1000)} s: ${String(log.events)} events in the network log, ${String(log.findings.length)} findings, ${String(blocked.records)} net.blocked`,
    );
    if (audited !== undefined) {
      output.push(
        `offline: audit: ${String(audited.blocked)} blocked of the application, ${String(audited.control)} of the control program`,
      );
    }
    const inside = await namespace;
    if (netns) {
      problems.push(
        ...problemsOf('namespace', inside?.problems ?? ['not started: the session had no READY']),
      );
      if (inside?.problems.length === 0) {
        output.push(`offline: namespace without a network: READY ${String(inside.readyMs)}, quit`);
      }
    }

    if (netns || windows) {
      const record: SpikeRecord = {
        id: 'S-18',
        title:
          'Offline observation: the network log of a session with a terrain pack and the camera path, then 60 s at rest, and a start without a network (Linux) or a firewall audit (Windows)',
        outcome: problems.length === 0 ? 'pass' : 'fail',
        measured: {
          sessionSeconds: SESSION_MS / 1000,
          cameraPathFrames: frames,
          netLogEvents: log.events,
          netLogFindings: log.findings.length,
          blockedRecords: blocked.records,
          controlRecorded: recorded,
          controlLetOut: left.length,
          ...(inside === undefined ? {} : { namespaceReady: inside.problems.length === 0 }),
          ...(audited === undefined
            ? {}
            : { auditBlocked: audited.blocked, auditControlEvents: audited.control }),
        },
        note: (problems.length === 0
          ? 'No resolution, socket or request outside the app; planted ones are recorded and stopped. The offline build is ci/offline-build.sh. No advisory database is vendored: cargo deny reads it from the network in ci/full-check.sh.'
          : problems.join('; ')
        ).slice(0, 400),
      };
      const file = writeSpikeRecord(root, record, {});
      // Printed as every spike is, so that the log of the run holds the record.
      output.push(JSON.stringify(record, null, 2));
      output.push(`offline: S-18 record merged into ${file}`);
    } else {
      output.push('offline: no S-18 record: without --netns the third layer did not run');
    }

    output.push(...problems.map((problem) => `offline: ${problem}`));
    output.push(
      problems.length === 0
        ? `offline: ok: no request seen: ${path}`
        : `offline: FAILED with ${String(problems.length)} problem(s): ${path}`,
    );
    return { output, status: problems.length === 0 ? 0 : 1 };
  } finally {
    // Chromium's child processes may still be writing for a moment after the main process has ended.
    rmSync(temporary, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    artefact.close();
  }
}
