/**
 * Composition root of the Electron main process (STD-PAT-15).
 *
 * @remarks
 * Owns: the start-up order: the diagnostics log and main's top-level handlers first, the command-line
 * switches and the privileged scheme (before `ready`), then after `ready` the root registry, the
 * `app://` handler, the lock-down, the database thread, the one read of the build manifest, the
 * hardware probe's system facts, the IPC handlers and the window; on quit the clean close of the
 * database; and which events each part logs.
 * Does not own: what each part does (`diagnostics/`, `protocol/`, `security/`, `ipc/`, `probe/`,
 * `storage/`, `window/`).
 * Runs in: Electron main.
 *
 * A build made with `--mode spike` (`pnpm spike <id>`) also runs one spike (a page, or a part of main)
 * and exits with its result; in every other mode that branch is removed from the bundle.
 *
 * @see docs/plans/M00-foundations.md sections 2.4, 2.5, 2.7 and 3.4
 */
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { freemem, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  net,
  powerMonitor,
  protocol,
  session,
} from 'electron';
import type { BuildManifest, HardwareProfile, Settings } from '@miltiadis/domain';
import { EVENT_NAMES } from '../ipc-contract/names.ts';
import { PROBE_FILE_BYTES, PROBE_SEED } from '../ipc-contract/probe-pattern.ts';
import { exportDiagnostics } from './diagnostics/export.ts';
import { createDiagnosticsLog } from './diagnostics/log.ts';
import { installUncaughtHandlers, reportFault } from './diagnostics/uncaught.ts';
import { readBuildManifest, registerAppHandlers } from './ipc/handlers/app.ts';
import { registerDiagnosticsHandlers } from './ipc/handlers/diagnostics.ts';
import { registerPerfHandlers } from './ipc/handlers/perf.ts';
import { registerProbeHandlers } from './ipc/handlers/probe.ts';
import { registerSettingsHandlers } from './ipc/handlers/settings.ts';
import { createRegisterChannel } from './ipc/register.ts';
import { createSenderCheck } from './ipc/sender.ts';
import { createHardwareProbe, type HardwareProbe } from './probe/hardware-probe.ts';
import { readMachine } from './probe/machine.ts';
import { bufferCapBytes, privateBytesOf } from './probe/memory.ts';
import { writeProbeFile } from './probe/probe-file.ts';
import { askProbeUtility } from './probe/utility-client.ts';
import { createAppHandler } from './protocol/handler.ts';
import { nodeFilePort } from './protocol/files.ts';
import { createRootRegistry, type RootRegistry } from './protocol/roots.ts';
import { APP_ORIGIN, APP_SCHEME, registerSchemePrivileges } from './protocol/scheme.ts';
import { applyLockdown } from './security/lockdown.ts';
import { applySwitches } from './security/switches.ts';
import {
  isMainSpike,
  readSpikeRequest,
  SPIKE_PAGES,
  waitForPageResult,
  writeSpikeOutput,
  type MainSpikeId,
  type PageResult,
  type SpikeId,
  type SpikeOutput,
  type SpikeRequest,
} from './spike/run-spike.ts';
import { runS04 } from './spike/s04-run.ts';
import { measureCommit } from './spike/s05-commit.ts';
import { runS10 } from './spike/s10-run.ts';
import { runS12 } from './spike/s12-run.ts';
import { runS17 } from './spike/s17-run.ts';
import { timeRanges } from './spike/source-comparison.ts';
import { createStorageClient, type StorageReport } from './storage/client.ts';
import { createSettings } from './storage/repos/settings-repo.ts';
import createStorageThread from './storage/worker.ts?nodeWorker';
import type { ThreadData } from './storage/worker.ts';
import { createMainWindow } from './window/create-window.ts';

/** How long quitting waits for the database to close before it ends the thread. */
const STORAGE_CLOSE_MS = 3000;
/** The second scheme of the S-03 comparison; registered in a spike build only. */
const SOURCE_SCHEME = 'probesrc';
const spikeBuild = import.meta.env.MODE === 'spike';

/** The folder of this file in the build: `out/main`. */
const mainDir = dirname(fileURLToPath(import.meta.url));
/** The renderer build: `out/renderer` beside `out/main`, inside the ASAR archive when packaged. */
const bundleDir = join(mainDir, '..', 'renderer');
/** The kernel module, which the build puts beside the pages: workers fetch it from `app://bundle`. */
const kernelsFile = join(bundleDir, 'kernels.wasm');
/** The entry of the probe utility process, a file of its own in the build. */
const utilityEntry = join(mainDir, 'utility-entry.js');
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
  const isWarning = event === 'storage.rebuilt' || ('ok' in data && !data.ok);
  const level = event === 'error.uncaught' ? 'error' : isWarning ? 'warn' : 'info';
  log(level, 'storage', event, data);
}

/** What the running application takes from the database thread. */
interface Storage {
  readonly settings: Settings;
  readonly catalogueVersion: Promise<number | null>;
}

/**
 * Starts the database thread, which opens the catalogue while the window is being made, and returns
 * the settings over it and its version. Quitting waits for the clean close.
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
  });
  let closed = false;
  app.on('will-quit', (event) => {
    if (closed) return;
    event.preventDefault();
    void client.close(STORAGE_CLOSE_MS).finally(() => {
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
  return { settings, catalogueVersion: client.version };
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
async function chooseExportTarget(suggestedName: string): Promise<string | null> {
  const options = { defaultPath: suggestedName, filters: [{ name: 'ZIP', extensions: ['zip'] }] };
  const choice =
    mainWindow === undefined
      ? await dialog.showSaveDialog(options)
      : await dialog.showSaveDialog(mainWindow, options);
  return choice.canceled || choice.filePath === '' ? null : choice.filePath;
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
  app.on('render-process-gone', (_event, _contents, { reason }) => {
    // A window that is closed on purpose ends its process too.
    if (reason !== 'clean-exit') probe.windowGone();
  });
  app.on('will-quit', () => {
    probe.quit();
  });
  return probe;
}

/** Serves every channel. */
function registerIpc({ settings, catalogueVersion }: Storage, roots: RootRegistry): void {
  const register = createRegisterChannel({
    ipcMain,
    isAllowedSender: createSenderCheck(
      (contents) => mainWindow !== undefined && contents === mainWindow.webContents,
    ),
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
  });
  registerProbeHandlers(register, probe);
  registerSettingsHandlers(register, {
    settings,
    notify: (key) => {
      if (mainWindow === undefined || mainWindow.isDestroyed()) return;
      mainWindow.webContents.send(EVENT_NAMES.settingsChanged, { key });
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

/** Records a window whose page did not load. */
function reportLoadFailure(error: unknown): void {
  reportFault(log, 'main', 'window-load', error);
}

installUncaughtHandlers({ process, app, log });
app.on('quit', (_event, code) => {
  log('info', 'main', 'app.exit', { code });
  diagnostics.close();
});
applySwitches(app.commandLine);
registerSchemePrivileges(
  protocol,
  spikeBuild
    ? [
        {
          scheme: SOURCE_SCHEME,
          privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
        },
      ]
    : [],
);

app.on('window-all-closed', () => {
  app.quit();
});

/** Runs a spike that has no page; `folder` is its own and is removed afterwards. */
function runMainSpike(id: MainSpikeId, folder: string): Promise<PageResult> {
  switch (id) {
    case 'S-04':
      return runS04(utilityEntry, kernelsFile);
    case 'S-10':
      return runS10(utilityEntry, folder);
    case 'S-12':
      return runS12(join(mainDir, 's12-entry.js'));
    case 'S-17':
      return runS17(kernelsFile, app.getAppPath(), tmpdir());
  }
}

/** What main measures around a spike's page, once the page has passed. */
async function measureBesidePage(
  id: SpikeId,
  window: BrowserWindow,
): Promise<SpikeOutput['extra']> {
  const fetchFromMain = (url: string, init: { headers: Record<string, string> }) =>
    net.fetch(url, init);
  if (id === 'S-05') return measureCommit(window.webContents, () => app.getAppMetrics());
  if (id !== 'S-03') return {};
  return {
    ...(await timeRanges(fetchFromMain, `${APP_ORIGIN}/~probe/probe.bin`, 'netFetchHandler')),
    ...(await timeRanges(fetchFromMain, `${SOURCE_SCHEME}://probe/probe.bin`, 'registerSource')),
  };
}

/** Runs one spike and writes its record for the launcher (spike builds only). */
async function runSpike(request: SpikeRequest, roots: RootRegistry): Promise<void> {
  const { id } = request;
  const versions = runtimeVersions();
  const dir = await mkdtemp(join(tmpdir(), 'miltiadis-spike-'));
  let page: PageResult | null;
  let extra: SpikeOutput['extra'] = {};
  if (isMainSpike(id)) {
    page = await runMainSpike(id, dir);
  } else {
    if (id === 'S-03') {
      await writeProbeFile(dir, PROBE_SEED, PROBE_FILE_BYTES);
      roots.mount('~probe', dir);
      protocol.registerSource(SOURCE_SCHEME, {
        routes: [{ match: { host: 'probe' }, source: { type: 'directory', root: dir } }],
      });
    }
    // The handler refuses a query, so what a page is told stands in the fragment.
    const fragment = id === 'S-05' ? `#${String(bufferCapBytes(freemem()))}` : '';
    const url = `${APP_ORIGIN}${SPIKE_PAGES[id]}${fragment}`;
    const window = createMainWindow(BrowserWindow, { preloadPath }, reportLoadFailure, url);
    page = await waitForPageResult(window.webContents, 120_000);
    if (page?.outcome === 'pass') extra = await measureBesidePage(id, window);
  }
  await writeSpikeOutput(request, { id, page, extra, versions });
  await rm(dir, { recursive: true, force: true });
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
  protocol.handle(
    APP_SCHEME,
    createAppHandler({
      bundleDir,
      roots,
      files: nodeFilePort,
      // Reason code and status only, never a path (M0 plan 4.5).
      report: ({ status, reason }) => {
        log('warn', 'main', 'protocol.rejected', { status, reason });
      },
    }),
  );
  applyLockdown(app, session.defaultSession, {
    onBlocked: (url) => {
      let scheme = 'unparsable';
      try {
        scheme = new URL(url).protocol.slice(0, -1);
      } catch {
        // an unparsable URL is blocked all the same; the scheme is all that is logged
      }
      log('warn', 'main', 'net.blocked', { scheme });
    },
    extraLocalSchemes: spikeBuild ? [SOURCE_SCHEME] : [],
  });

  const spike = spikeBuild ? readSpikeRequest(process.argv) : null;
  if (spike !== null) {
    await runSpike(spike, roots);
    return;
  }
  // The thread and the window start together (M0 plan 2.7); a settings call waits for the thread.
  registerIpc(startStorage(), roots);
  mainWindow = createMainWindow(BrowserWindow, { preloadPath }, reportLoadFailure);
  log('info', 'main', 'window.created', {});
}

main().catch((error: unknown) => {
  reportFault(log, 'main', 'main-start', error);
  console.error(error);
  app.exit(1);
});
