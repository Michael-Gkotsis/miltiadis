/**
 * The lock-down of the shell: navigation, new windows, web views, permissions and every non-local
 * request (STD-SEC-04, STD-SEC-05; M0 plan 11.1).
 *
 * @remarks
 * Owns: the handlers that deny, and the one decision of what a local URL is.
 * Does not own: the window options (`window/window-options.ts`), the scheme privileges
 * (`protocol/scheme.ts`) or the content policy (`protocol/headers.ts`).
 * Runs in: Electron main. It takes the few Electron members it uses, so a test can drive the
 * handlers without Electron.
 *
 * SECURITY: the application makes no network request of any kind. Inside the app: `will-navigate`
 * and `will-redirect` are prevented, `setWindowOpenHandler` returns `deny`, a web view cannot attach,
 * and every permission request and check is refused (the capture permissions that M14 video needs
 * are not granted yet). In the session the spell checker is off (it would download a dictionary),
 * and every request whose URL is not `app://bundle`, `blob:` of that origin or `data:` is cancelled.
 * Chromium has background traffic that never reaches this filter (the dictionary download was one);
 * the offline test observes the process from outside (M00-T26). WebRTC does not reach it either: its
 * policy lets it use nothing but a proxy, and `switches.ts` names one that does not exist.
 * `shell.openExternal` is not used.
 */
import { APP_HOST, APP_SCHEME } from '../protocol/scheme.ts';

/** An event that can be prevented. */
export interface Preventable {
  preventDefault(): void;
}

/** The events of a `WebContents` that the lock-down listens to. */
export type GuardedEvent =
  'will-navigate' | 'will-redirect' | 'will-frame-navigate' | 'will-attach-webview';

/** The members of a `WebContents` that the lock-down uses. */
export interface GuardedContents {
  on(event: GuardedEvent, listener: (event: Preventable) => void): unknown;
  setWindowOpenHandler(handler: () => { action: 'deny' }): void;
  setWebRTCIPHandlingPolicy(policy: 'disable_non_proxied_udp'): void;
}

/** The members of a `Session` that the lock-down uses. */
export interface GuardedSession {
  setPermissionRequestHandler(
    handler: (contents: unknown, permission: string, callback: (granted: boolean) => void) => void,
  ): void;
  setPermissionCheckHandler(handler: () => boolean): void;
  setDevicePermissionHandler(handler: () => boolean): void;
  setSpellCheckerEnabled(enable: boolean): void;
  setSpellCheckerLanguages(languages: string[]): void;
  readonly webRequest: {
    onBeforeRequest(
      filter: { urls: string[] },
      listener: (
        details: { url: string },
        callback: (response: { cancel: boolean }) => void,
      ) => void,
    ): void;
  };
}

/** The members of `app` that the lock-down uses. */
export interface GuardedApp {
  on(
    event: 'web-contents-created',
    listener: (event: unknown, contents: GuardedContents) => void,
  ): unknown;
}

/** What the lock-down may be told. */
export interface LockdownOptions {
  /** Called with the URL of every request that was cancelled (the log writes the scheme only). */
  readonly onBlocked?: (url: string) => void;
  /** Further schemes that count as local (a spike's second scheme); none in a product build. */
  readonly extraLocalSchemes?: readonly string[];
}

/**
 * True for a URL the application itself serves: `app://bundle/...`, `blob:app://bundle/...` and `data:`;
 * and for an extra scheme the caller named.
 */
export function isLocalUrl(url: string, extraLocalSchemes: readonly string[] = []): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  const scheme = parsed.protocol.slice(0, -1);
  if (scheme === APP_SCHEME) return parsed.host === APP_HOST;
  if (scheme === 'data') return true;
  if (scheme === 'blob') return parsed.pathname.startsWith(`${APP_SCHEME}://${APP_HOST}/`);
  return extraLocalSchemes.includes(scheme);
}

/** Locks one `WebContents`: no navigation, no new window, no web view, no socket of WebRTC. */
export function lockContents(contents: GuardedContents): void {
  const prevent = (event: Preventable): void => {
    event.preventDefault();
  };
  contents.on('will-navigate', prevent);
  contents.on('will-redirect', prevent);
  contents.on('will-frame-navigate', prevent);
  contents.on('will-attach-webview', prevent);
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
}

/** Locks the session: every permission is refused and every non-local request is cancelled. */
export function lockSession(session: GuardedSession, options: LockdownOptions = {}): void {
  // The spell checker downloads its dictionary from Google (en-us-10-2.bdic): found by the network log
  // of the first S-01 run. That request never reaches `webRequest`, and the `spellcheck: false` window
  // option alone does not stop it, so the session's spell checker is switched off here.
  session.setSpellCheckerEnabled(false);
  session.setSpellCheckerLanguages([]);
  session.setPermissionRequestHandler((_contents, _permission, callback) => {
    callback(false);
  });
  session.setPermissionCheckHandler(() => false);
  session.setDevicePermissionHandler(() => false);
  session.webRequest.onBeforeRequest({ urls: ['<all_urls>'] }, (details, callback) => {
    const local = isLocalUrl(details.url, options.extraLocalSchemes);
    if (!local) options.onBlocked?.(details.url);
    callback({ cancel: !local });
  });
}

/** Applies the whole lock-down; call before the first window is created. */
export function applyLockdown(
  app: GuardedApp,
  session: GuardedSession,
  options: LockdownOptions = {},
): void {
  app.on('web-contents-created', (_event, contents) => {
    lockContents(contents);
  });
  lockSession(session, options);
}
