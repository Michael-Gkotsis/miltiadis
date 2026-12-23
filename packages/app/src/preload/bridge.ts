/**
 * The object the preload gives the page as `window.bridge` (M0 plan 7.5; STD-SEC-07).
 *
 * @remarks
 * Owns: `Bridge`, its whole surface, and `createBridge`: one function for each channel, frozen at
 * every level. `etc/app-bridge.api.md` lists it, and a test fails when the list is stale.
 * Does not own: parsing. Main parses requests (`../main/ipc/register.ts`) and the renderer parses
 * replies (`../renderer/shared/api/`), so no schema library is bundled here.
 * Runs in: Electron preload, sandboxed: no `Buffer`, `events` or `timers`. It takes `ipcRenderer`
 * as an argument, so a test needs no Electron.
 *
 * SECURITY: the page never gets `ipcRenderer`, a function that takes a channel name, or an event
 * object. Every reply is `unknown` here.
 */
import { CHANNEL_NAMES, EVENT_NAMES } from '../ipc-contract/names.ts';

/** The part of Electron's `ipcRenderer` that the bridge uses. */
export interface IpcRendererPort {
  invoke(channel: string, request: unknown): Promise<unknown>;
  on(channel: string, listener: (event: unknown, payload: unknown) => void): unknown;
  removeListener(channel: string, listener: (event: unknown, payload: unknown) => void): unknown;
}

/** The whole surface the page sees. */
export interface Bridge {
  readonly app: { readonly getBuildInfo: () => Promise<unknown> };
  readonly settings: {
    readonly get: (key: string) => Promise<unknown>;
    readonly set: (key: string, value: unknown) => Promise<unknown>;
    /** Calls `listener` with the key after each stored setting; returns the function that stops it. */
    readonly onChanged: (listener: (key: string) => void) => () => void;
  };
  readonly perf: { readonly mark: (name: string, tMs: number) => Promise<unknown> };
  readonly diagnostics: {
    readonly log: (
      level: string,
      event: string,
      data: Readonly<Record<string, unknown>>,
    ) => Promise<unknown>;
    readonly exportBundle: () => Promise<unknown>;
  };
  readonly probe: {
    readonly begin: () => Promise<unknown>;
    readonly sample: (label: string) => Promise<unknown>;
    readonly finish: (rendererPart: unknown) => Promise<unknown>;
  };
  readonly packs: {
    readonly open: (item: number) => Promise<unknown>;
    readonly close: (mountId: string) => Promise<unknown>;
  };
}

/** Builds the frozen bridge over `ipc`. */
export function createBridge(ipc: IpcRendererPort): Bridge {
  return Object.freeze({
    app: Object.freeze({
      getBuildInfo: () => ipc.invoke(CHANNEL_NAMES.getBuildInfo, {}),
    }),
    settings: Object.freeze({
      get: (key: string) => ipc.invoke(CHANNEL_NAMES.settingsGet, { key }),
      set: (key: string, value: unknown) => ipc.invoke(CHANNEL_NAMES.settingsSet, { key, value }),
      onChanged: (listener: (key: string) => void) => {
        // SAFETY: only main sends this event, with the payload of `settingsChanged`; the event
        // object stays here, and the renderer's adapter checks the key.
        const forward = (_event: unknown, payload: unknown): void => {
          listener((payload as { readonly key: string }).key);
        };
        ipc.on(EVENT_NAMES.settingsChanged, forward);
        return () => {
          ipc.removeListener(EVENT_NAMES.settingsChanged, forward);
        };
      },
    }),
    perf: Object.freeze({
      mark: (name: string, tMs: number) => ipc.invoke(CHANNEL_NAMES.perfMark, { name, tMs }),
    }),
    diagnostics: Object.freeze({
      log: (level: string, event: string, data: Readonly<Record<string, unknown>>) =>
        ipc.invoke(CHANNEL_NAMES.diagnosticsLog, { level, event, data }),
      exportBundle: () => ipc.invoke(CHANNEL_NAMES.diagnosticsExport, {}),
    }),
    probe: Object.freeze({
      begin: () => ipc.invoke(CHANNEL_NAMES.probeBegin, {}),
      sample: (label: string) => ipc.invoke(CHANNEL_NAMES.probeSample, { label }),
      finish: (rendererPart: unknown) => ipc.invoke(CHANNEL_NAMES.probeFinish, { rendererPart }),
    }),
    packs: Object.freeze({
      open: (item: number) => ipc.invoke(CHANNEL_NAMES.packsOpen, { item }),
      close: (mountId: string) => ipc.invoke(CHANNEL_NAMES.packsClose, { mountId }),
    }),
  });
}
