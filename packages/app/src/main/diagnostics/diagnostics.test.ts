import { EventEmitter } from 'node:events';
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32 } from 'node:zlib';
import { afterEach, expect, test } from 'vitest';
import { DiagnosticData, DiagnosticEvent, DiagnosticRecord } from '@miltiadis/domain';
import { exportDiagnostics } from './export.ts';
import { createFaultNotice } from './fault-notice.ts';
import { createDiagnosticsLog, type DiagnosticsLog } from './log.ts';
import { installUncaughtHandlers } from './uncaught.ts';

const MIB = 1024 * 1024;

/** Data that each event accepts; the type demands one for every event. */
const SAMPLE: Readonly<Record<DiagnosticEvent, Readonly<Record<string, unknown>>>> = {
  'app.start': { appVersion: '0.0.0', electron: '45.0.0', platform: 'linux' },
  'app.ready': { ms: 812 },
  'app.exit': { code: 0 },
  'window.created': {},
  'protocol.rejected': { status: 403, reason: 'outside-root' },
  'ipc.rejected': { channel: 'settings:set', code: 'ipc.bad-request' },
  'csp.violation': { directive: 'img-src', scheme: 'https' },
  'net.blocked': { scheme: 'https' },
  'storage.opened': { ok: true, version: 1, ms: 12 },
  'storage.migrated': { from: 0, to: 1 },
  'storage.rebuilt': { key: 'ui.locale' },
  'kernel.selftest': { ok: true },
  'graphics.checked': { graphicsClass: 'hardware', renderer: 'Radeon Vega (radeonsi, LLVM 15)' },
  'gpu.probed': { status: 'unavailable', reason: 'no-adapter' },
  'probe.completed': { ms: 9000 },
  'library.scanned': { roots: 1, scanned: 2, indexed: 2, problems: 0, ms: 40 },
  'pack.indexed': { status: 'ok', layers: 2, bytes: 8192 },
  'pack.hash-mismatch': { code: 'hash' },
  'pack.opened': { layers: 2, ms: 12 },
  'pack.open-failed': { code: 'pack.missing' },
  'pack.closed': {},
  'pack.deleted': {},
  'pack.delete-failed': {},
  'error.uncaught': { source: 'window-error', name: 'TypeError', place: 'index.js:1:2' },
};

const folders: string[] = [];
const logs: DiagnosticsLog[] = [];

afterEach(() => {
  // Closed first: Windows removes no open file.
  for (const log of logs.splice(0)) log.close();
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

function tempFolder(): string {
  const folder = realpathSync.native(mkdtempSync(join(tmpdir(), 'miltiadis-log-')));
  folders.push(folder);
  return folder;
}

/** A log in `folder`, with the lines it echoed to the console. */
function openLog(folder: string) {
  const echoed: string[] = [];
  const log = createDiagnosticsLog({
    folder,
    now: () => 1_800_000_000_000,
    echo: (_level, line) => echoed.push(line),
  });
  logs.push(log);
  return { log, echoed };
}

/** Every record of every log file in `folder`, each held to the schema of a line. */
const records = (folder: string) =>
  readdirSync(folder).flatMap((name) =>
    readFileSync(join(folder, name), 'utf8')
      .split('\n')
      .filter((line) => line !== '')
      .map((line) => DiagnosticRecord.parse(JSON.parse(line))),
  );

test(
  'every event takes its declared data keys and refuses any other',
  {
    tags: ['security'],
  },
  () => {
    const folder = tempFolder();
    const { log, echoed } = openLog(folder);
    for (const event of DiagnosticEvent.options) {
      expect(DiagnosticData[event].safeParse(SAMPLE[event]).success, event).toBe(true);
      const extra = { ...SAMPLE[event], file: 'alpha' };
      expect(DiagnosticData[event].safeParse(extra).success, event).toBe(false);
    }
    // The writer holds the same rule at run time: nothing is written, and the console says so.
    // SAFETY: the wrong key is the point of the call.
    log.write('info', 'main', 'app.ready', { ms: 1, file: 'alpha' } as { ms: number });
    log.write('info', 'renderer', 'graphics.checked', {
      graphicsClass: 'hardware',
      renderer: 'C:\\Users\\pat',
    });
    log.write('info', 'main', 'app.ready', { ms: 1 });
    expect(records(folder).map((record) => record.data)).toEqual([{ ms: 1 }]);
    expect(echoed).toEqual([
      'diagnostics.refused event=app.ready',
      'diagnostics.refused event=graphics.checked',
      'app.ready ms=1',
    ]);
  },
);

// `slow` (test-strategy Rule 4): about 250 ms against the 50 ms cap of a unit test; it writes more than
// five files of 2 MiB.
test(
  'the log rotates at 2 MiB, keeps five files and never throws when it cannot write',
  { tags: ['format', 'slow'] },
  () => {
    const folder = tempFolder();
    const { log } = openLog(folder);
    const renderer = 'x'.repeat(120);
    // About 9 000 records fill one file, so this is more than six files' worth.
    for (let i = 0; i < 56_000; i += 1) {
      log.write('info', 'renderer', 'graphics.checked', { graphicsClass: 'hardware', renderer });
    }
    const names = readdirSync(folder).sort();
    expect(names).toHaveLength(5);
    expect(names).not.toContain('app-1.jsonl');
    for (const name of names)
      expect(statSync(join(folder, name)).size).toBeLessThanOrEqual(2 * MIB);
    expect(
      names.slice(0, 4).every((name) => statSync(join(folder, name)).size > 2 * MIB - 300),
    ).toBe(true);
    // A new start appends to the newest file, after a line that a stopped process left unfinished.
    log.close();
    const newest = join(folder, names[4] ?? '');
    writeFileSync(newest, '{"ts":', 'utf8');
    openLog(folder).log.write('info', 'main', 'app.exit', { code: 0 });
    expect(readFileSync(newest, 'utf8').split('\n')).toEqual([
      '{"ts":',
      expect.stringContaining('"app.exit"'),
      '',
    ]);

    // A folder that cannot be made: said once, and the application goes on.
    const file = join(tempFolder(), 'taken');
    writeFileSync(file, '');
    const broken = openLog(join(file, 'diagnostics'));
    broken.log.write('info', 'main', 'app.ready', { ms: 1 });
    broken.log.write('info', 'main', 'app.ready', { ms: 2 });
    expect(broken.echoed.filter((line) => line.startsWith('diagnostics.write-failed'))).toEqual([
      expect.stringMatching(/^diagnostics\.write-failed code=E[A-Z]+$/),
    ]);
  },
);

/** The entries of a zip in store mode, read from its central directory, with each checksum held. */
function unzip(zip: Buffer): ReadonlyMap<string, string> {
  const end = zip.length - 22;
  expect(zip.readUInt32LE(end)).toBe(0x06054b50);
  const entries = new Map<string, string>();
  let at = zip.readUInt32LE(end + 16);
  for (let i = 0; i < zip.readUInt16LE(end + 10); i += 1) {
    expect(zip.readUInt32LE(at)).toBe(0x02014b50);
    const size = zip.readUInt32LE(at + 20);
    const nameLength = zip.readUInt16LE(at + 28);
    const local = zip.readUInt32LE(at + 42);
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength);
    expect(zip.readUInt32LE(local)).toBe(0x04034b50);
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const data = zip.subarray(start, start + size);
    expect(crc32(data), name).toBe(zip.readUInt32LE(at + 16));
    entries.set(name, data.toString('utf8'));
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return entries;
}

test(
  'the export holds the files that its README lists and no others',
  {
    tags: ['format'],
  },
  async () => {
    const userData = tempFolder();
    const logFolder = join(userData, 'diagnostics');
    openLog(logFolder).log.write('info', 'main', 'app.ready', { ms: 1 });
    writeFileSync(join(logFolder, 'notes.txt'), 'not a log file');
    writeFileSync(join(userData, 'build-manifest.json'), '{"kind":"build-manifest"}');
    const target = join(userData, 'bundle.zip');
    const deps = {
      logFolder,
      profileFile: join(userData, 'hardware-profile.json'),
      manifestFile: join(userData, 'build-manifest.json'),
      now: () => 1_800_000_000_000,
    };
    const listed = async () => {
      const reply = await exportDiagnostics({
        ...deps,
        chooseTarget: () => Promise.resolve(target),
      });
      const zip = readFileSync(target);
      expect(reply).toEqual({ saved: true, bytes: zip.length });
      const entries = unzip(zip);
      const readme = entries.get('README.txt') ?? '';
      const lines = [...readme.matchAll(/^- ([^:]+):/gm)].map((match) => match[1]);
      expect(lines).toEqual([...entries.keys()]);
      return entries;
    };

    expect([...(await listed()).keys()]).toEqual([
      'README.txt',
      'build-manifest.json',
      'diagnostics/app-1.jsonl',
    ]);
    writeFileSync(deps.profileFile, '{"kind":"hardware-profile"}');
    const entries = await listed();
    expect(entries.get('hardware-profile.json')).toBe('{"kind":"hardware-profile"}');
    expect(entries.get('diagnostics/app-1.jsonl')).toBe(
      readFileSync(join(logFolder, 'app-1.jsonl'), 'utf8'),
    );

    rmSync(target);
    const cancelled = await exportDiagnostics({
      ...deps,
      chooseTarget: () => Promise.resolve(null),
    });
    expect(cancelled).toEqual({ saved: false, bytes: 0 });
    expect(readdirSync(userData)).not.toContain('bundle.zip');
  },
);

test(
  'an uncaught error puts no message, path or host name into a record',
  {
    tags: ['security'],
  },
  () => {
    const folder = tempFolder();
    const { log, echoed } = openLog(folder);
    const process = new EventEmitter();
    const app = new EventEmitter();
    installUncaughtHandlers({ process, app, log: log.write, serious: () => undefined });
    const secret = 'field-laptop-07 /home/pat/plans/alpha.tk C:\\Users\\pat\\alpha.tk';

    process.emit('uncaughtException', new TypeError(secret));
    process.emit(
      'unhandledRejection',
      Object.assign(new Error(secret), { name: secret, code: secret }),
    );
    process.emit('unhandledRejection', secret);
    app.emit('render-process-gone', {}, {}, { reason: 'crashed', exitCode: 139 });
    app.emit('render-process-gone', {}, {}, { reason: 'clean-exit', exitCode: 0 });
    app.emit('child-process-gone', {}, { type: 'GPU', reason: 'oom', exitCode: 1 });

    const written = records(folder).map((record) => record.data);
    expect(written).toEqual([
      {
        source: 'uncaught-exception',
        name: 'TypeError',
        place: expect.stringMatching(/^diagnostics\.test\.ts:\d+:\d+$/) as string,
      },
      expect.objectContaining({ source: 'unhandled-rejection', name: 'Error' }),
      { source: 'unhandled-rejection', name: 'string' },
      { source: 'render-process-gone', code: 'crashed', exitCode: 139 },
      { source: 'child-process-gone', name: 'GPU', code: 'oom', exitCode: 1 },
    ]);
    for (const text of [JSON.stringify(written), echoed.join('\n')]) {
      expect(text).not.toMatch(/field-laptop|alpha|pat\b|[\\/]/);
    }
  },
);

test(
  'the window is told of the first serious fault once, after it listens; a GPU process or a clean end is none',
  { tags: ['format'] },
  () => {
    const cases = [
      { event: 'uncaughtException', payload: [new Error('x')], told: 'uncaught-exception' },
      { event: 'unhandledRejection', payload: ['x'], told: 'unhandled-rejection' },
      {
        event: 'child-process-gone',
        payload: [{}, { type: 'Utility', reason: 'crashed', exitCode: 139 }],
        told: 'child-process-gone',
      },
      {
        event: 'child-process-gone',
        payload: [{}, { type: 'GPU', reason: 'crashed', exitCode: 1 }],
        told: null,
      },
      {
        event: 'child-process-gone',
        payload: [{}, { type: 'Utility', reason: 'clean-exit', exitCode: 0 }],
        told: null,
      },
      // With the window's own process gone there is nothing to show a message.
      {
        event: 'render-process-gone',
        payload: [{}, {}, { reason: 'crashed', exitCode: 139 }],
        told: null,
      },
    ];
    for (const { event, payload, told } of cases) {
      const source = new EventEmitter();
      const sent: string[] = [];
      const notice = createFaultNotice((fault) => sent.push(fault));
      installUncaughtHandlers({
        process: source,
        app: source,
        log: () => undefined,
        serious: notice.raise,
      });
      source.emit(event, ...payload);
      // Held while the page loads.
      expect.soft(sent, event).toEqual([]);
      notice.windowReady();
      // A later fault, and another load of the page, send nothing more.
      source.emit(event, ...payload);
      notice.windowReady();
      expect.soft(sent, `${event} ${JSON.stringify(payload)}`).toEqual(told === null ? [] : [told]);
    }

    // A fault of a running window is told at once.
    const sent: string[] = [];
    const notice = createFaultNotice((fault) => sent.push(fault));
    notice.windowReady();
    notice.raise('storage-thread');
    expect(sent).toEqual(['storage-thread']);
  },
);
