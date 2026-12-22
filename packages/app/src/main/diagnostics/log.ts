/**
 * The writer of the diagnostics log: JSON Lines, rotated at 2 MiB, five files (M0 plan 3.5;
 * STD-LOG-01).
 *
 * @remarks
 * Owns: the files `app-<n>.jsonl` of one folder, their rotation, and the console line of each record.
 * Does not own: the events and their data (`@miltiadis/domain`), the export (`export.ts`) or who
 * calls it. One writer exists, in main.
 * Runs in: Electron main.
 *
 * `n` only counts up: the highest is the file being written, and a new file removes the one five
 * before it. Nothing is renamed.
 *
 * A record is written with one synchronous call to a file that stays open, so it is in the system's
 * hands before `write` returns: nothing waits in a buffer at a quit or after an uncaught exception.
 * Nothing is opened before the first record.
 *
 * A disk that is full or read-only never stops the application: the failure is said once on the
 * console and each later record tries again.
 *
 * SECURITY: a record whose data breaks its event's schema is not written (STD-LOG-02).
 */
import {
  closeSync,
  fstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readSync,
  rmSync,
  writeSync,
} from 'node:fs';
import { join } from 'node:path';
import { DiagnosticData, type DiagnosticRecord, type LogDiagnostic } from '@miltiadis/domain';

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const FILES_KEPT = 5;
const LOG_FILE = /^app-([1-9]\d*)\.jsonl$/;

/** What the writer needs. */
export interface DiagnosticsLogOptions {
  /** `<userData>/diagnostics`. */
  readonly folder: string;
  /** Wall clock, Unix epoch milliseconds. */
  readonly now: () => number;
  /** Puts a line on the console: every record, and the writer's own two complaints. */
  readonly echo: (level: DiagnosticRecord['level'], line: string) => void;
}

/** The one writer. */
export interface DiagnosticsLog {
  readonly write: LogDiagnostic;
  /** Closes the file; a later record opens it again. */
  close(): void;
}

/** The log files of `folder`, oldest first. A folder that cannot be read has none. */
export function logFiles(folder: string): { readonly name: string; readonly n: number }[] {
  let names: string[];
  try {
    names = readdirSync(folder);
  } catch {
    return [];
  }
  return names
    .flatMap((name) => {
      const n = LOG_FILE.exec(name)?.[1];
      return n === undefined ? [] : [{ name, n: Number(n) }];
    })
    .sort((a, b) => a.n - b.n);
}

interface OpenFile {
  readonly fd: number;
  readonly n: number;
  bytes: number;
}

/** True when the file ends in the middle of a line, as after a full disk or a stopped process. */
function isUnfinished(fd: number, bytes: number): boolean {
  const last = Buffer.alloc(1);
  return bytes > 0 && readSync(fd, last, 0, 1, bytes - 1) === 1 && last[0] !== 0x0a;
}

/** Makes the writer of `options.folder`. */
export function createDiagnosticsLog(options: DiagnosticsLogOptions): DiagnosticsLog {
  const { folder, now, echo } = options;
  let file: OpenFile | undefined;
  let hasComplained = false;

  const close = (): void => {
    if (file === undefined) return;
    const { fd } = file;
    file = undefined;
    closeSync(fd);
  };

  /** Opens file `n` for appending; a line left unfinished is ended first. */
  const open = (n: number): OpenFile => {
    const fd = openSync(join(folder, `app-${String(n)}.jsonl`), 'a+', 0o600);
    let bytes = fstatSync(fd).size;
    if (isUnfinished(fd, bytes)) bytes += writeSync(fd, '\n');
    return { fd, n, bytes };
  };

  const append = (line: Buffer): void => {
    if (file === undefined) {
      mkdirSync(folder, { recursive: true, mode: 0o700 });
      file = open(logFiles(folder).at(-1)?.n ?? 1);
    }
    if (file.bytes + line.length > MAX_FILE_BYTES) {
      const next = file.n + 1;
      close();
      for (const old of logFiles(folder)) {
        if (old.n <= next - FILES_KEPT) rmSync(join(folder, old.name), { force: true });
      }
      file = open(next);
    }
    const written = writeSync(file.fd, line);
    file.bytes += written;
    if (written < line.length) throw Object.assign(new Error('short write'), { code: 'ENOSPC' });
  };

  return {
    write(level, pkg, event, data) {
      if (!DiagnosticData[event].safeParse(data).success) {
        echo('error', `diagnostics.refused event=${event}`);
        return;
      }
      const record = { ts: now(), level, pkg, event, data };
      try {
        append(Buffer.from(`${JSON.stringify(record)}\n`));
      } catch (error) {
        const code = (error as { readonly code?: unknown }).code;
        if (!hasComplained) echo('error', `diagnostics.write-failed code=${String(code)}`);
        hasComplained = true;
        try {
          close();
        } catch {
          // the descriptor is gone with the disk; the next record opens a new one
        }
      }
      const facts = Object.entries(data).map(([name, value]) => ` ${name}=${String(value)}`);
      echo(level, `${event}${facts.join('')}`);
    },
    close,
  };
}
