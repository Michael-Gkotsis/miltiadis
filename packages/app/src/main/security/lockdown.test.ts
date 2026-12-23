import { expect, test } from 'vitest';
import {
  applyLockdown,
  type GuardedApp,
  type GuardedContents,
  type GuardedEvent,
  type GuardedSession,
  type Preventable,
} from './lockdown.ts';

/** A web contents that records its listeners, so the test can fire them as Electron would. */
function fakeContents(): {
  contents: GuardedContents;
  fire(event: GuardedEvent): boolean;
  openHandler(): { action: 'deny' } | undefined;
  webRtcPolicy(): string | undefined;
} {
  const listeners = new Map<GuardedEvent, (event: Preventable) => void>();
  let handler: (() => { action: 'deny' }) | undefined;
  let policy: string | undefined;
  return {
    contents: {
      on(event, listener) {
        listeners.set(event, listener);
      },
      setWindowOpenHandler(next) {
        handler = next;
      },
      setWebRTCIPHandlingPolicy(next) {
        policy = next;
      },
    },
    fire(event) {
      let prevented = false;
      listeners.get(event)?.({ preventDefault: () => (prevented = true) });
      return prevented;
    },
    openHandler: () => handler?.(),
    webRtcPolicy: () => policy,
  };
}

/** A session that records what the lock-down installs. */
function fakeSession() {
  const state: {
    spellChecker: boolean;
    languages: string[];
    permissionRequest?: Parameters<GuardedSession['setPermissionRequestHandler']>[0];
    permissionCheck?: () => boolean;
    device?: () => boolean;
    beforeRequest?: Parameters<GuardedSession['webRequest']['onBeforeRequest']>[1];
    filter?: { urls: string[] };
  } = { spellChecker: true, languages: ['en-US'] };
  const session: GuardedSession = {
    setPermissionRequestHandler: (h) => (state.permissionRequest = h),
    setPermissionCheckHandler: (h) => (state.permissionCheck = h),
    setDevicePermissionHandler: (h) => (state.device = h),
    setSpellCheckerEnabled: (enable) => (state.spellChecker = enable),
    setSpellCheckerLanguages: (languages) => (state.languages = languages),
    webRequest: {
      onBeforeRequest(filter, listener) {
        state.filter = filter;
        state.beforeRequest = listener;
      },
    },
  };
  return { session, state };
}

test(
  'every web contents that is created denies navigation, redirects, new windows, web views and direct WebRTC',
  { tags: ['security'] },
  () => {
    let created: ((event: unknown, contents: GuardedContents) => void) | undefined;
    const app: GuardedApp = {
      on(_event, listener) {
        created = listener;
      },
    };
    applyLockdown(app, fakeSession().session);
    const page = fakeContents();
    created?.({}, page.contents); // Electron fires this for the window and for every frame's contents
    for (const event of [
      'will-navigate',
      'will-redirect',
      'will-frame-navigate',
      'will-attach-webview',
    ] as const) {
      expect.soft(page.fire(event), event).toBe(true);
    }
    expect.soft(page.openHandler()).toEqual({ action: 'deny' });
    expect.soft(page.webRtcPolicy()).toBe('disable_non_proxied_udp');
  },
);

test(
  'the session refuses every permission and the spell checker, and cancels every request that is not the app itself',
  { tags: ['security'] },
  () => {
    const { session, state } = fakeSession();
    const blocked: string[] = [];
    applyLockdown({ on: () => undefined }, session, { onBlocked: (url) => blocked.push(url) });

    expect.soft(state.spellChecker, 'it would download a dictionary').toBe(false);
    expect.soft(state.languages).toEqual([]);
    expect.soft(state.permissionCheck?.()).toBe(false);
    expect.soft(state.device?.()).toBe(false);
    for (const permission of [
      'media',
      'geolocation',
      'notifications',
      'clipboard-read',
      'midi',
      'fullscreen',
    ]) {
      let granted: boolean | undefined;
      state.permissionRequest?.({}, permission, (value) => (granted = value));
      expect.soft(granted, permission).toBe(false);
    }

    expect.soft(state.filter).toEqual({ urls: ['<all_urls>'] });
    const cancelled = (url: string): boolean | undefined => {
      let cancel: boolean | undefined;
      state.beforeRequest?.({ url }, (response) => (cancel = response.cancel));
      return cancel;
    };
    for (const url of [
      'https://example.com/x',
      'http://localhost:5173/',
      'ws://127.0.0.1:5173/',
      'file:///etc/passwd',
      'ftp://example.com/x',
      'app://other/index.html',
      'app://bundle:8080/index.html',
      'blob:https://example.com/uuid',
      'not a url',
    ]) {
      expect.soft(cancelled(url), url).toBe(true);
    }
    for (const url of [
      'app://bundle/index.html',
      'app://bundle/~probe/probe.bin',
      'blob:app://bundle/1234-5678',
      'data:text/plain;base64,aGk=',
    ]) {
      expect.soft(cancelled(url), url).toBe(false);
    }
    expect.soft(blocked.length, 'every cancelled request is reported').toBe(9);
  },
);
