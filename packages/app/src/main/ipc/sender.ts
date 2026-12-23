/**
 * Who may call a channel: the live main frame of our window at `app://bundle` (STD-SEC-06).
 *
 * @remarks
 * Owns: the sender rule of every channel.
 * Does not own: which web contents is the application window (the composition root says), or what
 * happens to a refused call (`register.ts`).
 * Runs in: Electron main. It reads the few members it needs, so a test needs no Electron.
 *
 * SECURITY: any frame of any page can in principle send IPC. The rule asks for all of: the web
 * contents of our window; a frame that still exists; no parent, so never a subframe; and the exact
 * origin. The origin is compared as the string Chromium reports, never parsed from a URL: a page's
 * URL does not say who controls it, and Node's `URL` gives `null` for a custom scheme.
 */
import { APP_ORIGIN } from '../protocol/scheme.ts';

/** The members of a `WebFrameMain` that the rule reads. */
export interface SenderFrame {
  readonly origin: string;
  readonly parent: unknown;
  readonly detached: boolean;
  isDestroyed(): boolean;
}

/** The members of an `IpcMainInvokeEvent` that the rule reads. */
export interface SenderEvent {
  readonly sender: unknown;
  /** `null` once the frame has navigated away or been destroyed. */
  readonly senderFrame: SenderFrame | null;
}

/** True when the call may be served. */
export type SenderCheck = (event: SenderEvent) => boolean;

/** Makes the rule; `isAppContents` answers whether a web contents is the application window's. */
export function createSenderCheck(isAppContents: (contents: unknown) => boolean): SenderCheck {
  return (event) => {
    // Electron throws when a frame that has been disposed of is read; that call is refused too.
    try {
      const frame = event.senderFrame;
      return (
        frame !== null &&
        !frame.isDestroyed() &&
        !frame.detached &&
        frame.parent === null &&
        frame.origin === APP_ORIGIN &&
        isAppContents(event.sender)
      );
    } catch {
      return false;
    }
  };
}
