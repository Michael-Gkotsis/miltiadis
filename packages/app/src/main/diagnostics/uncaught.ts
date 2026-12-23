/**
 * Main's top-level handlers: what nothing else caught, and a child process that died (STD-ERR-02).
 *
 * @remarks
 * Owns: `reportFault`, the one shape of an `error.uncaught` record in main, and the handlers of
 * `uncaughtException`, `unhandledRejection`, `render-process-gone` and `child-process-gone`.
 * Does not own: the renderer's handlers (`../../renderer/app/report.ts`) or the database thread's,
 * which is the thread's `error` event (`../storage/client.ts`).
 * Runs in: Electron main. It takes `process` and `app` as arguments, so a test needs no Electron.
 *
 * With a handler of our own, Electron shows no error dialog (it would show a stack) and the
 * application goes on, as it does when that dialog is closed. A record holds a class name or code
 * and a place, never a message (STD-LOG-02).
 */
import { errorFacts, type DiagnosticRecord, type LogDiagnostic } from '@miltiadis/domain';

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
}): void {
  const { log } = deps;
  deps.process.on('uncaughtException', (error) => {
    reportFault(log, 'main', 'uncaught-exception', error);
  });
  deps.process.on('unhandledRejection', (reason) => {
    reportFault(log, 'main', 'unhandled-rejection', reason);
  });
  // `clean-exit` is how a process ends when it was meant to.
  const gone = (source: string, { reason, exitCode, type }: GoneDetails): void => {
    if (reason === 'clean-exit') return;
    log('error', 'main', 'error.uncaught', {
      source,
      ...(type === undefined ? {} : { name: type.replaceAll(' ', '-') }),
      code: reason,
      exitCode,
    });
  };
  deps.app.on('render-process-gone', (_event, _contents, details) => {
    gone('render-process-gone', details);
  });
  deps.app.on('child-process-gone', (_event, details) => {
    gone('child-process-gone', details);
  });
}
