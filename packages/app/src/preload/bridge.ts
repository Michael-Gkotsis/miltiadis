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
 * object. Every reply is `unknown` here. A path goes one way only, from Electron to main: a file that the
 * page made up itself has none, and main refuses the empty one.
 */
import { CHANNEL_NAMES, EVENT_NAMES } from '../ipc-contract/names.ts';

/** The part of Electron's `ipcRenderer` that the bridge uses. */
export interface IpcRendererPort {
  invoke(channel: string, request: unknown): Promise<unknown>;
  on(channel: string, listener: (event: unknown, payload: unknown) => void): unknown;
  removeListener(channel: string, listener: (event: unknown, payload: unknown) => void): unknown;
}

/** Electron's `webUtils.getPathForFile`: where a file lies that the person dropped or chose. */
export type PathOfFile = (file: File) => string;

/** The whole surface the page sees. */
export interface Bridge {
  readonly app: {
    readonly getBuildInfo: () => Promise<unknown>;
    readonly restart: () => Promise<unknown>;
  };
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
    /** Calls `listener` with the source of a fault main tells of; returns the function that stops it. */
    readonly onFault: (listener: (source: unknown) => void) => () => void;
  };
  readonly probe: {
    readonly begin: () => Promise<unknown>;
    readonly sample: (label: string) => Promise<unknown>;
    readonly finish: (rendererPart: unknown) => Promise<unknown>;
  };
  readonly packs: {
    readonly list: (sort: string, after: unknown, limit: number) => Promise<unknown>;
    readonly get: (item: number) => Promise<unknown>;
    readonly recent: (limit: number) => Promise<unknown>;
    readonly open: (item: number, isBeside: boolean) => Promise<unknown>;
    readonly openOverview: (item: number) => Promise<unknown>;
    readonly openFolder: () => Promise<unknown>;
    readonly openZip: () => Promise<unknown>;
    /** Opens what the person dropped; the page passes the file and never learns where it lies. */
    readonly openDropped: (file: File) => Promise<unknown>;
    readonly cancelUnpack: () => Promise<unknown>;
    /** Calls `listener` while a zip is unpacked; returns the function that stops it. */
    readonly onUnpacking: (listener: (progress: unknown) => void) => () => void;
    readonly close: (mountId: string, isBeside: boolean) => Promise<unknown>;
    readonly delete: (item: number) => Promise<unknown>;
    readonly addHeights: (request: unknown) => Promise<unknown>;
    readonly removeHeights: (mountId: string, patchId: string) => Promise<unknown>;
  };
  readonly newPack: {
    readonly chooseFiles: (purpose: string, kept: readonly number[]) => Promise<unknown>;
    /** Reads what the person dropped; the page passes the files and never learns where they lie. */
    readonly addDropped: (
      purpose: string,
      kept: readonly number[],
      files: readonly File[],
    ) => Promise<unknown>;
    readonly addKept: (mountId: string) => Promise<unknown>;
    readonly answer: (request: unknown) => Promise<unknown>;
    readonly preview: (request: unknown) => Promise<unknown>;
    readonly build: (request: unknown) => Promise<unknown>;
    readonly cancel: (purpose: string, forget: boolean) => Promise<unknown>;
    readonly lookAtJoin: (request: unknown) => Promise<unknown>;
    readonly join: (request: unknown) => Promise<unknown>;
    readonly unfinished: () => Promise<unknown>;
    readonly resume: (id: string) => Promise<unknown>;
    readonly forgetArea: (id: string) => Promise<unknown>;
    /** Calls `listener` while main reads files or builds; returns the function that stops it. */
    readonly onProgress: (listener: (progress: unknown) => void) => () => void;
  };
  readonly library: {
    readonly listRoots: () => Promise<unknown>;
    readonly addRoot: () => Promise<unknown>;
    readonly removeRoot: (rootId: number) => Promise<unknown>;
    readonly rescan: () => Promise<unknown>;
    readonly listProblems: (after: unknown, limit: number) => Promise<unknown>;
    /** Calls `listener` with the kinds after the catalogue changed; returns the function that stops it. */
    readonly onChanged: (listener: (kinds: unknown) => void) => () => void;
  };
  readonly clipboard: { readonly writeText: (text: string) => Promise<unknown> };
  readonly drawings: {
    readonly openFile: () => Promise<unknown>;
  };
  readonly export: {
    readonly saveFile: (kind: string, name: string, bytes: Uint8Array) => Promise<unknown>;
    /** One step of writing a video in pieces. */
    readonly video: (step: unknown) => Promise<unknown>;
  };
  readonly projects: {
    readonly list: () => Promise<unknown>;
    readonly create: (head: unknown, entries: unknown) => Promise<unknown>;
    readonly open: (uid: string) => Promise<unknown>;
    readonly openFile: () => Promise<unknown>;
    readonly autosave: (change: unknown) => Promise<unknown>;
    readonly saveFile: (isElsewhere: boolean, mayReplace: boolean) => Promise<unknown>;
    readonly remove: (uid: string) => Promise<unknown>;
    readonly versions: () => Promise<unknown>;
    readonly keepVersion: (name: string | null) => Promise<unknown>;
    readonly changeVersion: (n: number, change: unknown) => Promise<unknown>;
    readonly goBack: (n: number) => Promise<unknown>;
    readonly openVersion: (n: number, name: string) => Promise<unknown>;
  };
  readonly print: {
    readonly begin: (setup: unknown) => Promise<unknown>;
    readonly page: (page: unknown) => Promise<unknown>;
    readonly savePdf: (job: string, name: string) => Promise<unknown>;
    readonly send: (job: string) => Promise<unknown>;
    readonly cancel: (job: string) => Promise<unknown>;
  };
  readonly sheets: {
    /**
     * Takes the file of a sheet: `by` is `dialog`, `drop` for `file`, which the person dropped, or `sheet` for
     * the kept copy of the sheet `kept`. The page passes the file and never learns where it lies.
     */
    readonly choose: (
      by: string,
      file: File | null,
      kept: { readonly mountId: string; readonly sheetId: string } | null,
    ) => Promise<unknown>;
    readonly look: (page: number, layersOff: readonly string[] | null) => Promise<unknown>;
    readonly prepare: (mountId: string, drawing: unknown) => Promise<unknown>;
    readonly build: (request: unknown) => Promise<unknown>;
    readonly cancel: (forget: boolean) => Promise<unknown>;
    readonly change: (request: unknown) => Promise<unknown>;
    readonly remove: (mountId: string, sheetId: string) => Promise<unknown>;
  };
}

/**
 * Calls `listener` with `pick` of each payload of the event `name`; returns the function that stops
 * it. The event object stays here.
 */
function subscribe<T>(
  ipc: IpcRendererPort,
  name: string,
  pick: (payload: unknown) => T,
  listener: (value: T) => void,
): () => void {
  const forward = (_event: unknown, payload: unknown): void => {
    listener(pick(payload));
  };
  ipc.on(name, forward);
  return () => {
    ipc.removeListener(name, forward);
  };
}

/** Builds the frozen bridge over `ipc`. */
export function createBridge(ipc: IpcRendererPort, pathOf: PathOfFile): Bridge {
  return Object.freeze({
    app: Object.freeze({
      getBuildInfo: () => ipc.invoke(CHANNEL_NAMES.getBuildInfo, {}),
      restart: () => ipc.invoke(CHANNEL_NAMES.appRestart, {}),
    }),
    settings: Object.freeze({
      get: (key: string) => ipc.invoke(CHANNEL_NAMES.settingsGet, { key }),
      set: (key: string, value: unknown) => ipc.invoke(CHANNEL_NAMES.settingsSet, { key, value }),
      onChanged: (listener: (key: string) => void) =>
        // SAFETY: only main sends this event, with the payload of `settingsChanged`; the renderer's
        // adapter checks the key.
        subscribe(
          ipc,
          EVENT_NAMES.settingsChanged,
          (payload) => (payload as { readonly key: string }).key,
          listener,
        ),
    }),
    perf: Object.freeze({
      mark: (name: string, tMs: number) => ipc.invoke(CHANNEL_NAMES.perfMark, { name, tMs }),
    }),
    diagnostics: Object.freeze({
      log: (level: string, event: string, data: Readonly<Record<string, unknown>>) =>
        ipc.invoke(CHANNEL_NAMES.diagnosticsLog, { level, event, data }),
      exportBundle: () => ipc.invoke(CHANNEL_NAMES.diagnosticsExport, {}),
      onFault: (listener: (source: unknown) => void) =>
        // SAFETY: only main sends this event, with the payload of `diagnosticsFault`; the
        // renderer's adapter checks the source.
        subscribe(
          ipc,
          EVENT_NAMES.diagnosticsFault,
          (payload) => (payload as { readonly source: unknown }).source,
          listener,
        ),
    }),
    probe: Object.freeze({
      begin: () => ipc.invoke(CHANNEL_NAMES.probeBegin, {}),
      sample: (label: string) => ipc.invoke(CHANNEL_NAMES.probeSample, { label }),
      finish: (rendererPart: unknown) => ipc.invoke(CHANNEL_NAMES.probeFinish, { rendererPart }),
    }),
    packs: Object.freeze({
      list: (sort: string, after: unknown, limit: number) =>
        ipc.invoke(CHANNEL_NAMES.packsList, { sort, after, limit }),
      get: (item: number) => ipc.invoke(CHANNEL_NAMES.packsGet, { item }),
      recent: (limit: number) => ipc.invoke(CHANNEL_NAMES.packsRecent, { limit }),
      open: (item: number, isBeside: boolean) =>
        ipc.invoke(CHANNEL_NAMES.packsOpen, { item, isBeside }),
      openOverview: (item: number) => ipc.invoke(CHANNEL_NAMES.packsOpenOverview, { item }),
      openFolder: () => ipc.invoke(CHANNEL_NAMES.packsOpenFolder, {}),
      openZip: () => ipc.invoke(CHANNEL_NAMES.packsOpenZip, {}),
      openDropped: (file: File) =>
        ipc.invoke(CHANNEL_NAMES.packsOpenDropped, { path: pathOf(file) }),
      cancelUnpack: () => ipc.invoke(CHANNEL_NAMES.packsCancelUnpack, {}),
      onUnpacking: (listener: (progress: unknown) => void) =>
        subscribe(ipc, EVENT_NAMES.packUnpacking, (payload) => payload, listener),
      close: (mountId: string, isBeside: boolean) =>
        ipc.invoke(CHANNEL_NAMES.packsClose, { mountId, isBeside }),
      delete: (item: number) => ipc.invoke(CHANNEL_NAMES.packsDelete, { item }),
      addHeights: (request: unknown) => ipc.invoke(CHANNEL_NAMES.packsAddHeights, request),
      removeHeights: (mountId: string, patchId: string) =>
        ipc.invoke(CHANNEL_NAMES.packsRemoveHeights, { mountId, patchId }),
    }),
    newPack: Object.freeze({
      chooseFiles: (purpose: string, kept: readonly number[]) =>
        ipc.invoke(CHANNEL_NAMES.newPackChooseFiles, { purpose, kept }),
      addDropped: (purpose: string, kept: readonly number[], files: readonly File[]) =>
        ipc.invoke(CHANNEL_NAMES.newPackAddDropped, {
          ...{ purpose, kept },
          paths: Array.from(files, pathOf),
        }),
      addKept: (mountId: string) => ipc.invoke(CHANNEL_NAMES.newPackAddKept, { mountId }),
      answer: (request: unknown) => ipc.invoke(CHANNEL_NAMES.newPackAnswer, request),
      preview: (request: unknown) => ipc.invoke(CHANNEL_NAMES.newPackPreview, request),
      build: (request: unknown) => ipc.invoke(CHANNEL_NAMES.newPackBuild, request),
      cancel: (purpose: string, forget: boolean) =>
        ipc.invoke(CHANNEL_NAMES.newPackCancel, { purpose, forget }),
      lookAtJoin: (request: unknown) => ipc.invoke(CHANNEL_NAMES.newPackLookAtJoin, request),
      join: (request: unknown) => ipc.invoke(CHANNEL_NAMES.newPackJoin, request),
      unfinished: () => ipc.invoke(CHANNEL_NAMES.newPackUnfinished, {}),
      resume: (id: string) => ipc.invoke(CHANNEL_NAMES.newPackResume, { id }),
      forgetArea: (id: string) => ipc.invoke(CHANNEL_NAMES.newPackForgetArea, { id }),
      onProgress: (listener: (progress: unknown) => void) =>
        subscribe(ipc, EVENT_NAMES.newPackProgress, (payload) => payload, listener),
    }),
    library: Object.freeze({
      listRoots: () => ipc.invoke(CHANNEL_NAMES.libraryListRoots, {}),
      addRoot: () => ipc.invoke(CHANNEL_NAMES.libraryAddRoot, {}),
      removeRoot: (rootId: number) => ipc.invoke(CHANNEL_NAMES.libraryRemoveRoot, { rootId }),
      rescan: () => ipc.invoke(CHANNEL_NAMES.libraryRescan, {}),
      listProblems: (after: unknown, limit: number) =>
        ipc.invoke(CHANNEL_NAMES.libraryListProblems, { after, limit }),
      onChanged: (listener: (kinds: unknown) => void) =>
        // SAFETY: only main sends this event, with the payload of `catalogueChanged`; the
        // renderer's adapter checks the kinds.
        subscribe(
          ipc,
          EVENT_NAMES.catalogueChanged,
          (payload) => (payload as { readonly kinds: unknown }).kinds,
          listener,
        ),
    }),
    clipboard: Object.freeze({
      writeText: (text: string) => ipc.invoke(CHANNEL_NAMES.clipboardWriteText, { text }),
    }),
    drawings: Object.freeze({
      openFile: () => ipc.invoke(CHANNEL_NAMES.drawingsOpenFile, {}),
    }),
    export: Object.freeze({
      saveFile: (kind: string, name: string, bytes: Uint8Array) =>
        ipc.invoke(CHANNEL_NAMES.exportSaveFile, { kind, name, bytes }),
      video: (step: unknown) => ipc.invoke(CHANNEL_NAMES.exportVideo, { step }),
    }),
    projects: Object.freeze({
      list: () => ipc.invoke(CHANNEL_NAMES.projectsList, {}),
      create: (head: unknown, entries: unknown) =>
        ipc.invoke(CHANNEL_NAMES.projectsCreate, { head, entries }),
      open: (uid: string) => ipc.invoke(CHANNEL_NAMES.projectsOpen, { uid }),
      openFile: () => ipc.invoke(CHANNEL_NAMES.projectsOpenFile, {}),
      autosave: (change: unknown) => ipc.invoke(CHANNEL_NAMES.projectsAutosave, change),
      saveFile: (isElsewhere: boolean, mayReplace: boolean) =>
        ipc.invoke(CHANNEL_NAMES.projectsSaveFile, { isElsewhere, mayReplace }),
      remove: (uid: string) => ipc.invoke(CHANNEL_NAMES.projectsRemove, { uid }),
      versions: () => ipc.invoke(CHANNEL_NAMES.projectsVersions, {}),
      keepVersion: (name: string | null) => ipc.invoke(CHANNEL_NAMES.projectsKeepVersion, { name }),
      changeVersion: (n: number, change: unknown) =>
        ipc.invoke(CHANNEL_NAMES.projectsChangeVersion, { n, change }),
      goBack: (n: number) => ipc.invoke(CHANNEL_NAMES.projectsGoBack, { n }),
      openVersion: (n: number, name: string) =>
        ipc.invoke(CHANNEL_NAMES.projectsOpenVersion, { n, name }),
    }),
    print: Object.freeze({
      begin: (setup: unknown) => ipc.invoke(CHANNEL_NAMES.printBegin, setup),
      page: (page: unknown) => ipc.invoke(CHANNEL_NAMES.printPage, page),
      savePdf: (job: string, name: string) => ipc.invoke(CHANNEL_NAMES.printSavePdf, { job, name }),
      send: (job: string) => ipc.invoke(CHANNEL_NAMES.printSend, { job }),
      cancel: (job: string) => ipc.invoke(CHANNEL_NAMES.printCancel, { job }),
    }),
    sheets: Object.freeze({
      choose: (
        by: string,
        file: File | null,
        kept: { readonly mountId: string; readonly sheetId: string } | null,
      ) => {
        const more = by === 'drop' && file !== null ? { path: pathOf(file) } : {};
        const { mountId, sheetId } = kept ?? {};
        const from = by === 'sheet' ? { by, mountId, sheetId } : { by, ...more };
        return ipc.invoke(CHANNEL_NAMES.sheetsChoose, { from });
      },
      look: (page: number, layersOff: readonly string[] | null) =>
        ipc.invoke(CHANNEL_NAMES.sheetsLook, { page, layersOff }),
      prepare: (mountId: string, drawing: unknown) =>
        ipc.invoke(CHANNEL_NAMES.sheetsPrepare, { mountId, drawing }),
      build: (request: unknown) => ipc.invoke(CHANNEL_NAMES.sheetsBuild, request),
      cancel: (forget: boolean) => ipc.invoke(CHANNEL_NAMES.sheetsCancel, { forget }),
      change: (request: unknown) => ipc.invoke(CHANNEL_NAMES.sheetsChange, request),
      remove: (mountId: string, sheetId: string) =>
        ipc.invoke(CHANNEL_NAMES.sheetsRemove, { mountId, sheetId }),
    }),
  });
}
