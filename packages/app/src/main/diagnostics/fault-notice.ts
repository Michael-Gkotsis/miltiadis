/**
 * Telling the window that something in the background failed: once, and not before it listens
 * (STD-ERR-02).
 *
 * @remarks
 * Owns: holding the first serious fault until the window has loaded its page, and sending it once.
 * Does not own: what is serious (`uncaught.ts`, the composition root for the database thread), the
 * record of it (the log), or the event and the message (`ipc-contract/`, the renderer).
 * Runs in: Electron main.
 *
 * The first fault is the one told: a message says to restart, and a later fault would say no more.
 */
import type { FaultSource } from '../../ipc-contract/diagnostics.ts';

/** What main tells of serious faults, and of the window that is to hear of them. */
export interface FaultNotice {
  readonly raise: (source: FaultSource) => void;
  /** The window's page has loaded, so it listens. */
  readonly windowReady: () => void;
}

/** Makes the notice over `send`, which gives the event to the window. */
export function createFaultNotice(send: (source: FaultSource) => void): FaultNotice {
  let first: FaultSource | undefined;
  let isReady = false;
  let isSent = false;
  const deliver = (): void => {
    if (!isReady || isSent || first === undefined) return;
    // Set first: a fault of the sending must not send again.
    isSent = true;
    send(first);
  };
  return {
    raise(source) {
      first ??= source;
      deliver();
    },
    windowReady() {
      isReady = true;
      deliver();
    },
  };
}
