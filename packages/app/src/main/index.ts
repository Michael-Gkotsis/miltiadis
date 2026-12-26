/**
 * Composition root of the Electron main process (STD-PAT-15).
 *
 * @remarks
 * Owns: the start-up order: the diagnostics log and main's top-level handlers first, the command-line switches
 * and the privileged scheme (before `ready`), then after `ready` the root registry, the `app://` handler, the
 * lock-down, the database thread, the one read of the build manifest, the hardware probe's system facts, the
 * maker of packs, the printing, the IPC handlers and the window; when the library is scanned (at start and
 * when the window regains focus); on quit the end of a build and the clean close of the database and of the
 * open packs; which events each part logs; that the window hears of a serious fault; and that one instance
 * runs at a time.
 * Does not own: what each part does (`diagnostics/`, `protocol/`, `security/`, `ipc/`, `pack-builder/`, `packs/`,
 * `print/`, `probe/`, `storage/`, `window/`).
 * Runs in: Electron main.
 *
 * A build made with `--mode spike` (`pnpm spike <id>`) also runs one platform canary (a page, or a
 * part of main) and exits with its result; in every other mode that branch is removed from the bundle.
 *
 * @see docs/plans/M00-foundations.md sections 2.4, 2.5, 2.7 and 3.4
 */
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import { freemem, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  powerMonitor,
  protocol,
  session,
  shell,
} from 'electron';
import type { BuildManifest, HardwareProfile, Settings } from '@miltiadis/domain';
import type { ExportKind, VideoKind } from '../ipc-contract/export.ts';
import { EVENT_NAMES } from '../ipc-contract/names.ts';
import { SHEET_VIEW_ROOT } from '../ipc-contract/sheets.ts';
import type { FilesPurpose } from '../ipc-contract/new-pack.ts';
import { PROBE_FILE_BYTES } from '../ipc-contract/probe-pattern.ts';
import { exportDiagnostics } from './diagnostics/export.ts';
import { saveExport } from './export/save-file.ts';
import { createVideoSaver, type VideoSaver } from './export/video-file.ts';
import { createProjects, type Projects } from './projects/projects.ts';
import { PROJECT_FILE_ENDING } from './projects/project-file.ts';
import { createFaultNotice } from './diagnostics/fault-notice.ts';
import { createDiagnosticsLog } from './diagnostics/log.ts';
import { installUncaughtHandlers, reportFault } from './diagnostics/uncaught.ts';
import { createRestart } from './restart.ts';
import { readBuildManifest, registerAppHandlers } from './ipc/handlers/app.ts';
import { DRAWING_FILE_ENDINGS } from './exchange/drawing-file.ts';
import { registerClipboardHandlers } from './ipc/handlers/clipboard.ts';
import { registerDrawingHandlers } from './ipc/handlers/drawings.ts';
import { registerExportHandlers } from './ipc/handlers/export.ts';
import { registerDiagnosticsHandlers } from './ipc/handlers/diagnostics.ts';
import { registerLibraryHandlers } from './ipc/handlers/library.ts';
import { registerAddedHeights } from './ipc/handlers/added-heights.ts';
import { registerNewPackHandlers } from './ipc/handlers/new-pack.ts';
import { registerPackHandlers } from './ipc/handlers/packs.ts';
import { registerPerfHandlers } from './ipc/handlers/perf.ts';
import { registerPrintHandlers } from './ipc/handlers/print.ts';
import { registerProbeHandlers } from './ipc/handlers/probe.ts';
import { registerProjectHandlers } from './ipc/handlers/projects.ts';
import { registerSheetHandlers } from './ipc/handlers/sheets.ts';
import { registerSettingsHandlers } from './ipc/handlers/settings.ts';
import { createRegisterChannel } from './ipc/register.ts';
import { createSenderCheck } from './ipc/sender.ts';
import type { BuilderCallDeps } from './pack-builder/builder-call.ts';
import { createBuilderClient } from './pack-builder/builder-client.ts';
import { checkGdalFiles } from './pack-builder/gdal-files.ts';
import { createPackPlace } from './pack-builder/pack-place.ts';
import { createPackMaker, type PackMaker } from './pack-builder/pack-maker.ts';
import { createPrintFiles } from './print/print-files.ts';
import { createPrintFonts } from './print/print-fonts.ts';
import { createPrintService, type PrintService } from './print/print-service.ts';
import { createPrintWindows } from './print/print-window.ts';
import { createPackMounts, type PackMounts } from './packs/mounts.ts';
import { createHardwareProbe, type HardwareProbe } from './probe/hardware-probe.ts';
import { readMachine } from './probe/machine.ts';
import { privateBytesOf } from './probe/memory.ts';
import { askProbeUtility } from './probe/utility-client.ts';
import { createAppHandler } from './protocol/handler.ts';
import { nodeFilePort } from './protocol/files.ts';
import { createPackRange } from './protocol/pack-range.ts';
import { createRootRegistry, type RootRegistry } from './protocol/roots.ts';
import { APP_ORIGIN, APP_SCHEME, registerSchemePrivileges } from './protocol/scheme.ts';
import { applyLockdown } from './security/lockdown.ts';
import { createPdfFiles } from './sheets/pdf-files.ts';
import { createPdfReader, previewFolderIn } from './sheets/pdf-window-reader.ts';
import { createPdfWindows } from './sheets/pdf-window.ts';
import { createSheetMaker, type SheetMaker } from './sheets/sheet-maker.ts';
import { applySwitches } from './security/switches.ts';
import {
  isMainSpike,
  readSpikeRequest,
  SPIKE_PAGES,
  waitForPageResult,
  writeSpikeOutput,
  type MainSpikeId,
  type PageResult,
  type SpikeRequest,
} from './spike/run-spike.ts';
import { runS04 } from './spike/s04-run.ts';
import { runS12 } from './spike/s12-run.ts';
import { runS17 } from './spike/s17-run.ts';
import { createStorageClient, type StorageReport } from './storage/client.ts';
import { createSettings } from './storage/repos/settings-repo.ts';
import type { CatalogueCall } from './storage/operations.ts';
import createStorageThread from './storage/worker.ts?nodeWorker';
import type { ThreadData } from './storage/worker.ts';
import { createMainWindow } from './window/create-window.ts';

/** How long quitting waits for the database to close before it ends the thread. */
const STORAGE_CLOSE_MS = 3000;
/** How long it waits for a build to stop and to remove what it wrote. */
const BUILD_STOP_MS = 5000;
const spikeBuild = import.meta.env.MODE === 'spike';

/** The folder of this file in the build: `out/main`. */
const mainDir = dirname(fileURLToPath(import.meta.url));
/** The renderer build: `out/renderer` beside `out/main`, inside the ASAR archive when packaged. */
const bundleDir = join(mainDir, '..', 'renderer');
/** The kernel module, which the build puts beside the pages: workers fetch it from `app://bundle`. */
const kernelsFile = join(bundleDir, 'kernels.wasm');
/** The geoid with which the pack builder turns heights above the ellipsoid into heights above the sea. */
const geoidFile = join(mainDir, 'egm96-15.tif');
const decodersFile = join(mainDir, 'decoders.wasm');
/** The data of the reader of PDF files. */
const pdfDataDir = join(mainDir, 'pdf-data');
/** The entry of the probe utility process, a file of its own in the build. */
const utilityEntry = join(mainDir, 'utility-entry.js');
/** The entry of the pack builder process. */
const builderEntry = join(mainDir, 'pack-builder-entry.js');
/** The preload build, CommonJS because the window is sandboxed. */
const preloadPath = join(mainDir, '..', 'preload', 'index.cjs');
/** When the process was created, in milliseconds since the Unix epoch. */
const processStartMs = process.getCreationTime() ?? Date.now() - process.uptime() * 1000;

/** The one application window, whose web contents alone may call a channel. */
let mainWindow: BrowserWindow | undefined;

/**
 * The one writer of the diagnostics log. Its console lines are what `release:smoke` and the journeys
 * read, so a warning or an error there is one in the log too.
 */
const diagnostics = createDiagnosticsLog({
  folder: join(app.getPath('userData'), 'diagnostics'),
  now: Date.now,
  echo: (level, line) => {
    if (level === 'error' || level === 'warn') console.warn(line);
    else console.log(line);
  },
});
const log = diagnostics.write;

function reportStorage(entry: StorageReport): void {
  const { event, ...data } = entry;
  const isWarning =
    event === 'storage.rebuilt' || event === 'pack.hash-mismatch' || ('ok' in data && !data.ok);
  const level = event === 'error.uncaught' ? 'error' : isWarning ? 'warn' : 'info';
  log(level, 'storage', event, data);
}

/** Stops a build that is under way; nothing until the maker of packs is there. */
let stopBuilding = (): Promise<void> => Promise.resolve();
/** Forgets the sheet that is worked on and closes its hidden window; nothing until its maker is there. */
let endSheets = (): void => undefined;

/** What the running application takes from the database thread. */
interface Storage {
  readonly settings: Settings;
  readonly catalogueVersion: Promise<number | null>;
  readonly catalogue: CatalogueCall;
}

/** Whether `contents` are those of the application's window, which has none once it is closed. */
function isMainWindow(contents: unknown): boolean {
  return (
    mainWindow !== undefined && !mainWindow.isDestroyed() && contents === mainWindow.webContents
  );
}

/** Sends an event to the window, when there is one. */
function sendToWindow(name: string, payload: unknown): void {
  if (mainWindow === undefined || mainWindow.isDestroyed()) return;
  mainWindow.webContents.send(name, payload);
}

/** Tells the window of the first serious fault of this run, once its page is there to hear it. */
const faultNotice = createFaultNotice((source) => {
  sendToWindow(EVENT_NAMES.diagnosticsFault, { source });
});

const restart = createRestart(app, { appImage: process.env['APPIMAGE'], argv: process.argv });

/**
 * Starts the database thread, which opens the catalogue while the window is being made, and returns
 * the settings and the catalogue over it, and its version. Quitting waits for the clean close.
 */
function startStorage(): Storage {
  const workerData: ThreadData = {
    folder: join(app.getPath('userData'), 'catalogue'),
    nowMs: Date.now(),
    appVersion: app.getVersion(),
    freshInstallId: randomUUID(),
  };
  const client = createStorageClient(createStorageThread({ workerData }), {
    report: reportStorage,
    changed: () => {
      sendToWindow(EVENT_NAMES.catalogueChanged, { kinds: ['terrain_pack'] });
    },
    lost: () => {
      faultNotice.raise('storage-thread');
    },
  });
  let closed = false;
  app.on('will-quit', (event) => {
    if (closed) return;
    event.preventDefault();
    const tooLong = new Promise((resolve) => setTimeout(resolve, BUILD_STOP_MS));
    const stopped = Promise.race([stopBuilding(), tooLong]);
    void Promise.allSettled([client.close(STORAGE_CLOSE_MS), stopped]).finally(() => {
      closed = true;
      app.quit();
    });
  });
  const settings = createSettings(client.rows, {
    now: Date.now,
    reportInvalid: (key) => {
      reportStorage({ event: 'storage.rebuilt', key });
    },
  });
  return { settings, catalogueVersion: client.version, catalogue: client.call };
}

/**
 * Reconciles the library with its folders now and each time the window regains focus (M1 plan 2.5),
 * which is how a pack that was copied in meanwhile appears.
 */
function watchLibrary(catalogue: CatalogueCall): void {
  const scan = (): void => {
    // Without a database there is no library; the thread has said why.
    void catalogue('library.scan', { force: false, nowMs: Date.now() }).catch(() => undefined);
  };
  scan();
  app.on('browser-window-focus', scan);
}

/** Asks the person for a folder; `null` when they cancel. */
async function chooseFolder(): Promise<string | null> {
  const options = { properties: ['openDirectory' as const] };
  const choice =
    mainWindow === undefined
      ? await dialog.showOpenDialog(options)
      : await dialog.showOpenDialog(mainWindow, options);
  return choice.canceled ? null : (choice.filePaths[0] ?? null);
}

/** Asks the person for a zipped pack; `null` when they cancel. */
async function chooseZip(): Promise<string | null> {
  const options = {
    properties: ['openFile' as const],
    filters: [{ name: 'ZIP', extensions: ['zip'] }],
  };
  const choice =
    mainWindow === undefined
      ? await dialog.showOpenDialog(options)
      : await dialog.showOpenDialog(mainWindow, options);
  return choice.canceled ? null : (choice.filePaths[0] ?? null);
}

/** Asks the person for a project file; `null` when they cancel. */
async function chooseProject(): Promise<string | null> {
  const options = {
    properties: ['openFile' as const],
    filters: [{ name: app.getName(), extensions: [PROJECT_FILE_ENDING] }],
  };
  const choice =
    mainWindow === undefined
      ? await dialog.showOpenDialog(options)
      : await dialog.showOpenDialog(mainWindow, options);
  return choice.canceled ? null : (choice.filePaths[0] ?? null);
}

/** Asks the person for a map sheet; `null` when they cancel. */
async function chooseSheet(): Promise<string | null> {
  // Drawings of other programs are offered too: the window says how to save them as PDF.
  const sheets = 'pdf png jpg jpeg tif tiff bmp webp mbtiles pmtiles cdr odg fodg'.split(' ');
  const options = {
    properties: ['openFile' as const],
    filters: [
      { name: 'PDF, PNG, JPEG, TIFF, BMP, WebP, MBTiles, PMTiles', extensions: sheets },
      { name: '*', extensions: ['*'] },
    ],
  };
  const choice =
    mainWindow === undefined
      ? await dialog.showOpenDialog(options)
      : await dialog.showOpenDialog(mainWindow, options);
  return choice.canceled ? null : (choice.filePaths[0] ?? null);
}

/** Asks the person for a file with drawings; `null` when they cancel. */
async function chooseDrawings(): Promise<string | null> {
  const options = {
    properties: ['openFile' as const],
    filters: [{ name: 'KML, KMZ, GeoJSON, GPX', extensions: DRAWING_FILE_ENDINGS }],
  };
  const choice =
    mainWindow === undefined
      ? await dialog.showOpenDialog(options)
      : await dialog.showOpenDialog(mainWindow, options);
  return choice.canceled ? null : (choice.filePaths[0] ?? null);
}

/** Makes the projects of this user, which are closed, with their file written, before the end. */
function startProjects(): Projects {
  const projects = createProjects({
    root: join(app.getPath('userData'), 'projects'),
    now: Date.now,
    newUid: () => randomUUID().replaceAll('-', ''),
    appVersion: app.getVersion(),
    chooseTarget: (name) => chooseExportTarget(name, PROJECT_FILE_ENDING),
    chooseFile: chooseProject,
    trash: (path) => shell.trashItem(path),
  });
  let closing: 'no' | 'now' | 'done' = 'no';
  app.on('will-quit', (event) => {
    if (closing === 'done') return;
    event.preventDefault();
    if (closing === 'now') return;
    closing = 'now';
    void projects
      .close()
      // What was changed is in the store already; only the version of this closing is missing.
      .catch((error: unknown) => {
        reportFault(log, 'main', 'projects-close', error);
      })
      .finally(() => {
        closing = 'done';
        app.quit();
      });
  });
  return projects;
}

/** Asks the person for map files; empty when they cancel. */
async function chooseFiles(): Promise<readonly string[]> {
  const options = { properties: ['openFile' as const, 'multiSelections' as const] };
  const choice =
    mainWindow === undefined
      ? await dialog.showOpenDialog(options)
      : await dialog.showOpenDialog(mainWindow, options);
  return choice.canceled ? [] : choice.filePaths;
}

/**
 * The folder of the GDAL programs. A packaged application starts its own and no others, and those only
 * when they are the files of its build; a development build takes `MILTIADIS_GDAL_BIN` or `PATH`.
 */
async function gdalFolder(): Promise<string | null> {
  if (!app.isPackaged) return process.env['MILTIADIS_GDAL_BIN'] ?? null;
  const folder = join(process.resourcesPath, 'gdal');
  const list = await readFile(join(app.getAppPath(), 'gdal-files.json'), 'utf8');
  if (!(await checkGdalFiles(folder, list))) throw new Error('gdal.changed');
  return folder;
}

/** What asks the builder process. */
function builderCalls(): BuilderCallDeps {
  let gdal: Promise<string | null> | undefined;
  return {
    ask: createBuilderClient(builderEntry),
    // Compared once in a run, before the first start.
    gdal: () => (gdal ??= gdalFolder()),
    decodersFile,
  };
}

/** Makes what makes map sheets, whose view the window reads below `~sheet`. */
function startSheetMaker(calls: BuilderCallDeps, roots: RootRegistry): SheetMaker {
  // Not in the folder of the packs, which holds nothing but what is in the library.
  const workFolder = join(app.getPath('userData'), 'sheet-work');
  const filesFolder = join(workFolder, 'files');
  const viewsFolder = join(workFolder, 'views');
  mkdirSync(viewsFolder, { recursive: true });
  roots.mount(SHEET_VIEW_ROOT, viewsFolder);
  const files = createPdfFiles(bundleDir, pdfDataDir, () => {
    log('warn', 'main', 'protocol.rejected', { status: 404, reason: 'not-found' });
  });
  const pdf = createPdfReader({
    files,
    openWindow: createPdfWindows(files, reportBlocked),
    previewFolder: previewFolderIn(filesFolder),
    freeMemory: freemem,
  });
  return createSheetMaker({
    ...calls,
    pdf,
    filesFolder,
    viewsFolder,
    report: (reason) => {
      log('warn', 'main', 'pack.open-failed', { code: `sheet.${reason}` });
    },
  });
}

/** Makes what builds packs, and heights for them, from files; quitting stops a build. */
function startPackMakers(
  calls: BuilderCallDeps,
  catalogue: CatalogueCall,
  packsFolder: string,
): Record<FilesPurpose, PackMaker> {
  const deps = {
    ...calls,
    kernelsFile,
    geoidFile,
    packsFolder,
    folderOf: (rootId: number) => catalogue('library.path', { rootId }),
    addFolder: async (folder: string) => {
      await catalogue('library.add', { path: folder, nowMs: Date.now() });
    },
    addPack: async (folder: string) => {
      if (dirname(folder) === packsFolder) {
        await catalogue('library.add', { path: packsFolder, nowMs: Date.now() });
      }
      return (await catalogue('library.addPack', { path: folder, nowMs: Date.now() })).item;
    },
    now: Date.now,
  };
  const make = (purpose: FilesPurpose, folder: string, turn: { isTaken: boolean }): PackMaker =>
    createPackMaker({
      ...deps,
      turn,
      filesFolder: join(packsFolder, folder),
      tell: (progress) => {
        sendToWindow(EVENT_NAMES.newPackProgress, { purpose, progress });
      },
      report: (code) => {
        log('warn', 'main', 'pack.open-failed', { code: `new-${purpose}.${code}` });
      },
    });
  const library = { isTaken: false };
  const makers = {
    pack: make('pack', '.new-pack-files', library),
    join: make('join', '.join-files', library),
    heights: make('heights', '.added-heights-files', { isTaken: false }),
  };
  return makers;
}

/** The versions of the running runtime. */
function runtimeVersions(): HardwareProfile['runtime'] {
  return {
    electron: process.versions.electron,
    chromium: process.versions.chrome,
    node: process.versions.node,
    v8: process.versions.v8,
    sqlite: process.versions['sqlite'] ?? 'unknown',
  };
}

/**
 * Reads the build manifest from the root of the archive, once. A packaged application without a
 * valid one says so; a development build has none.
 */
function startBuildInfo(): Promise<BuildManifest | null> {
  const manifest = readBuildManifest(() =>
    readFile(join(app.getAppPath(), 'build-manifest.json'), 'utf8'),
  );
  void manifest.then((read) => {
    // Not an event of the closed set, so a console line only.
    if (read === null && app.isPackaged) console.warn('build.manifest-invalid');
  });
  return manifest;
}

/** Asks the person where to save the export; `null` when they cancel. */
async function chooseExportTarget(
  suggestedName: string,
  kind: 'zip' | 'pdf' | typeof PROJECT_FILE_ENDING | ExportKind | VideoKind = 'zip',
): Promise<string | null> {
  const filters = [{ name: kind.toUpperCase(), extensions: [kind] }];
  const options = { defaultPath: suggestedName, filters };
  const choice =
    mainWindow === undefined
      ? await dialog.showSaveDialog(options)
      : await dialog.showSaveDialog(mainWindow, options);
  return choice.canceled || choice.filePath === '' ? null : choice.filePath;
}

/** Makes the writer of videos; one that is unfinished when the application ends leaves no file. */
function startVideoSaver(): VideoSaver {
  const saver = createVideoSaver({ chooseTarget: chooseExportTarget });
  app.on('will-quit', () => {
    saver.dropNow();
  });
  return saver;
}

/** Makes main's hardware probe and ties it to the life of the window and of the application. */
function startProbe(manifest: Promise<BuildManifest | null>, roots: RootRegistry): HardwareProbe {
  const probe = createHardwareProbe({
    folder: app.getPath('userData'),
    roots,
    manifest,
    runtime: runtimeVersions(),
    machine: readMachine,
    freeBytes: freemem,
    onBattery: () => powerMonitor.isOnBatteryPower(),
    rendererPrivateBytes: () =>
      mainWindow === undefined || mainWindow.isDestroyed()
        ? null
        : privateBytesOf(app.getAppMetrics(), mainWindow.webContents.getOSProcessId()),
    ask: askProbeUtility,
    utilityEntry,
    kernelsFile,
    fileBytes: PROBE_FILE_BYTES,
    capSwitchMiB: app.commandLine.getSwitchValue('probe-cap-mib'),
    now: Date.now,
    log,
  });
  app.on('render-process-gone', (_event, contents, { reason }) => {
    // A window that is closed on purpose ends its process too; the hidden one for printing is not meant.
    if (reason !== 'clean-exit' && isMainWindow(contents)) probe.windowGone();
  });
  app.on('will-quit', () => {
    probe.quit();
  });
  return probe;
}

/** Makes the printing, whose hidden window must end with the application's own. */
function startPrint(): PrintService {
  const files = createPrintFiles(() => {
    log('warn', 'main', 'protocol.rejected', { status: 404, reason: 'not-found' });
  });
  return createPrintService({
    files,
    openWindow: createPrintWindows(files, reportBlocked),
    fonts: createPrintFonts(join(bundleDir, 'assets')),
    chooseTarget: (name) => chooseExportTarget(name, 'pdf'),
    failed: (error) => {
      reportFault(log, 'main', 'print', error);
    },
  });
}

/** Makes the table of the open packs, whose handles are closed at quit. */
function startPackMounts(): PackMounts {
  const mounts = createPackMounts();
  app.on('will-quit', () => {
    void mounts.closeAll();
  });
  return mounts;
}

/** Serves every channel. */
function registerIpc(
  { settings, catalogueVersion, catalogue }: Storage,
  roots: RootRegistry,
  packMounts: PackMounts,
  print: PrintService,
): void {
  const register = createRegisterChannel({
    ipcMain,
    isAllowedSender: createSenderCheck(isMainWindow),
    // Channel and code only, never the payload (M0 plan 7.4).
    report: ({ channel, code }) => {
      log('warn', 'main', 'ipc.rejected', { channel, code });
    },
    validateResponses: import.meta.env.MODE !== 'production',
  });
  const manifest = startBuildInfo();
  const probe = startProbe(manifest, roots);
  registerAppHandlers(register, {
    manifest,
    runtime: runtimeVersions(),
    catalogueVersion,
    dataFolder: app.getPath('userData'),
    restart,
  });
  registerProbeHandlers(register, probe);
  registerClipboardHandlers(register, (text) => clipboard.writeText(text));
  registerDrawingHandlers(register, chooseDrawings);
  registerExportHandlers(
    register,
    (request) => saveExport({ chooseTarget: chooseExportTarget }, request),
    startVideoSaver(),
  );
  registerProjectHandlers(register, { projects: startProjects(), now: Date.now });
  registerPrintHandlers(register, print);
  const packsFolder = join(app.getPath('userData'), 'packs');
  const addedFolder = join(app.getPath('userData'), 'terrain-patches');
  const calls = builderCalls();
  const makers = startPackMakers(calls, catalogue, packsFolder);
  const sheets = startSheetMaker(calls, roots);
  stopBuilding = async () => {
    await Promise.all([...Object.values(makers), sheets].map((maker) => maker.cancel(true)));
  };
  endSheets = () => void sheets.cancel(true);
  registerSheetHandlers(register, {
    maker: sheets,
    mounts: packMounts,
    chooseFile: chooseSheet,
    addedFolder,
  });
  registerNewPackHandlers(register, {
    makers,
    chooseFiles,
    folderOf: (mountId) => packMounts.folderOf(mountId),
    placeOf: createPackPlace({ catalogue, addedFolder }),
  });
  registerAddedHeights(register, {
    maker: makers.heights,
    mounts: packMounts,
    catalogue,
    addedFolder,
    now: Date.now,
  });
  registerPackHandlers(register, {
    catalogue,
    mounts: packMounts,
    chooseFolder,
    chooseZip,
    packsFolder,
    addedFolder,
    unpacking: (progress) => {
      sendToWindow(EVENT_NAMES.packUnpacking, progress);
    },
    trash: (folder) => shell.trashItem(folder),
    now: Date.now,
    log,
  });
  registerLibraryHandlers(register, { catalogue, chooseFolder, now: Date.now });
  registerSettingsHandlers(register, {
    settings,
    notify: (key) => {
      sendToWindow(EVENT_NAMES.settingsChanged, { key });
    },
  });
  registerPerfHandlers(register, {
    processStartMs,
    now: Date.now,
    print: (line) => {
      console.log(line);
    },
    log,
    onMapFrame: (ms) => {
      probe.noteMapFrame(ms);
    },
  });
  registerDiagnosticsHandlers(register, {
    log,
    exportBundle: () =>
      exportDiagnostics({
        logFolder: join(app.getPath('userData'), 'diagnostics'),
        profileFile: join(app.getPath('userData'), 'hardware-profile.json'),
        manifestFile: join(app.getAppPath(), 'build-manifest.json'),
        chooseTarget: chooseExportTarget,
        now: Date.now,
      }),
  });
}

/** Records a request that a page made to anything but the application. */
function reportBlocked(url: string): void {
  let scheme = 'unparsable';
  try {
    scheme = new URL(url).protocol.slice(0, -1);
  } catch {
    // an unparsable URL is blocked all the same; the scheme is all that is logged
  }
  log('warn', 'main', 'net.blocked', { scheme });
}

/** Records a window whose page did not load. */
function reportLoadFailure(error: unknown): void {
  reportFault(log, 'main', 'window-load', error);
}

/** Runs a canary that has no page. */
function runMainSpike(id: MainSpikeId): Promise<PageResult> {
  switch (id) {
    case 'S-04':
      return runS04(utilityEntry, kernelsFile, join(mainDir, 's04-entry.js'));
    case 'S-12':
      return runS12(join(mainDir, 's12-entry.js'));
    case 'S-17':
      return runS17(kernelsFile, app.getAppPath(), tmpdir());
  }
}

/** Runs one canary and writes its record for the launcher (spike builds only). */
async function runSpike(request: SpikeRequest): Promise<void> {
  const { id } = request;
  let page: PageResult | null;
  if (isMainSpike(id)) {
    page = await runMainSpike(id);
  } else {
    const url = `${APP_ORIGIN}${SPIKE_PAGES[id]}`;
    const window = createMainWindow(BrowserWindow, { preloadPath }, reportLoadFailure, url);
    page = await waitForPageResult(window.webContents, 120_000);
  }
  await writeSpikeOutput(request, { id, page, versions: runtimeVersions() });
  app.exit(page === null || page.outcome === 'fail' ? 1 : 0);
}

async function main(): Promise<void> {
  log('info', 'main', 'app.start', {
    appVersion: app.getVersion(),
    electron: process.versions.electron,
    platform: process.platform,
  });
  await app.whenReady();
  const roots = createRootRegistry();
  const packMounts = startPackMounts();
  const packRange = createPackRange(packMounts);
  protocol.handle(
    APP_SCHEME,
    createAppHandler({
      bundleDir,
      roots,
      files: nodeFilePort,
      packs: packRange,
      // Reason code and status only, never a path (M0 plan 4.5).
      report: ({ status, reason }) => {
        log('warn', 'main', 'protocol.rejected', { status, reason });
      },
    }),
  );
  applyLockdown(app, session.defaultSession, { onBlocked: reportBlocked });

  const spike = spikeBuild ? readSpikeRequest(process.argv) : null;
  if (spike !== null) {
    await runSpike(spike);
    return;
  }
  // The thread and the window start together (M0 plan 2.7); a settings call waits for the thread.
  const storage = startStorage();
  const print = startPrint();
  registerIpc(storage, roots, packMounts, print);
  mainWindow = createMainWindow(BrowserWindow, { preloadPath }, reportLoadFailure);
  // A hidden window that is open would keep the application from ending.
  const endHidden = (): void => {
    print.close();
    endSheets();
  };
  mainWindow.once('closed', endHidden);
  // A page that is gone or loaded again no longer knows its job, whose pictures would stay in memory.
  mainWindow.webContents.on('render-process-gone', endHidden);
  mainWindow.webContents.on('did-finish-load', endHidden);
  // The page's script has run by then, so a fault that came before is not sent into nothing.
  mainWindow.webContents.once('did-finish-load', faultNotice.windowReady);
  log('info', 'main', 'window.created', {});
  watchLibrary(storage.catalogue);
}

/** A second start brings the window of the running application forward. */
function showWindow(): void {
  if (mainWindow === undefined || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
}

/** Starts the application: the handlers that must be there before `ready`, then `main`. */
function start(): void {
  installUncaughtHandlers({ process, app, log, serious: faultNotice.raise });
  app.on('quit', (_event, code) => {
    log('info', 'main', 'app.exit', { code });
    diagnostics.close();
  });
  applySwitches(app.commandLine);
  registerSchemePrivileges(protocol);
  app.on('second-instance', showWindow);
  app.on('window-all-closed', () => {
    app.quit();
  });
  main().catch((error: unknown) => {
    reportFault(log, 'main', 'main-start', error);
    console.error(error);
    app.exit(1);
  });
}

// One instance at a time, so one process writes the database and the log of a user-data folder. The
// lock is that folder's. A canary runs beside whatever else is open.
if (spikeBuild || app.requestSingleInstanceLock()) start();
else app.quit();
