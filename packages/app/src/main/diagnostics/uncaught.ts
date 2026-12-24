/**
 * Main's top-level handlers: what nothing else caught, and a child process that died (STD-ERR-02).
 *
 * @remarks
 * Owns: `reportFault`, the one shape of an `error.uncaught` record in main, and the handlers of
 * `uncaughtException`, `unhandledRejection`, `render-process-gone` and `child-process-gone`, and
 * which of these are serious enough to tell the window of.
 * Does not own: the renderer's handlers (`../../renderer/app/report.ts`), the database thread's,
 * which is the thread's `error` event (`../storage/client.ts`), or telling the window
 * (`fault-notice.ts`).
 * Runs in: Electron main. It takes `process` and `app` as arguments, so a test needs no Electron.
 *
 * With a handler of our own, Electron shows no error dialog (it would show a stack) and the
 * application goes on, as it does when that dialog is closed. A record holds a class name or code
 * and a place, never a message (STD-LOG-02).
 *
 * Serious, so told of: an exception or a rejection that nothing caught, and a child process that died.
 * Not the GPU process, which Chromium starts again, nor the window's own renderer, with which nothing
 * is left to show a message.
 */
import { errorFacts, type DiagnosticRecord, type LogDiagnostic } from '@miltiadis/domain';
import type { FaultSource } from '../../ipc-contract/diagnostics.ts';

/** The part of Node's `process` that the handlers use. */
export interface FaultProcess {
  on(
    event: 'uncaughtException' | 'unhandledRejection',
    listener: (error: unknown) => void,
  ): unknown;
}

/** What Electron says of a child process that died. */
export interface GoneDetails {
  readonly reason: string;
  readonly exitCode: number;
  /** Of `child-process-gone` only: `GPU`, `Utility` and the like. */
  readonly type?: string;
}

/** The part of Electron's `app` that the handlers use. */
export interface FaultApp {
  on(
    event: 'render-process-gone',
    listener: (event: unknown, contents: unknown, details: GoneDetails) => void,
  ): unknown;
  on(
    event: 'child-process-gone',
    listener: (event: unknown, details: GoneDetails) => void,
  ): unknown;
}

/** Records an error that `source` caught. */
export function reportFault(
  log: LogDiagnostic,
  pkg: DiagnosticRecord['pkg'],
  source: string,
  error: unknown,
): void {
  log('error', pkg, 'error.uncaught', { source, ...errorFacts(error) });
}

/** Installs main's handlers; call once, as early as main can. */
export function installUncaughtHandlers(deps: {
  readonly process: FaultProcess;
  readonly app: FaultApp;
  readonly log: LogDiagnostic;
  /** Called, after the record, for each fault that the window is to hear of. */
  readonly serious: (source: FaultSource) => void;
}): void {
  const { log, serious } = deps;
  deps.process.on('uncaughtException', (error) => {
    reportFault(log, 'main', 'uncaught-exception', error);
    serious('uncaught-exception');
  });
  deps.process.on('unhandledRejection', (reason) => {
    reportFault(log, 'main', 'unhandled-rejection', reason);
    serious('unhandled-rejection');
  });
  // `clean-exit` is how a process ends when it was meant to; false for such an end.
  const gone = (source: string, { reason, exitCode, type }: GoneDetails): boolean => {
    if (reason === 'clean-exit') return false;
    log('error', 'main', 'error.uncaught', {
      source,
      ...(type === undefined ? {} : { name: type.replaceAll(' ', '-') }),
      code: reason,
      exitCode,
    });
    return true;
  };
  deps.app.on('render-process-gone', (_event, _contents, details) => {
    gone('render-process-gone', details);
  });
  deps.app.on('child-process-gone', (_event, details) => {
    if (gone('child-process-gone', details) && details.type !== 'GPU') {
      serious('child-process-gone');
    }
  });
}
