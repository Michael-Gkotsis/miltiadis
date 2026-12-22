/**
 * Composition root of the Electron main process (STD-PAT-15).
 *
 * @remarks
 * Owns: the start-up order: the command-line switches and the privileged scheme (before `ready`), then
 * after `ready` the root registry, the `app://` handler, the lock-down, the IPC handlers and the window.
 * Does not own: what each part does (`protocol/`, `security/`, `ipc/`, `window/`), the database
 * thread (M00-T15) or the hardware probe (M00-T22).
 * Runs in: Electron main.
 *
 * A build made with `--mode spike` (`pnpm spike <id>`) also runs one spike page and exits with its
 * result; in every other mode that branch is removed from the bundle.
 *
 * @see docs/plans/M00-foundations.md sections 2.4, 2.5 and 2.7
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, ipcMain, net, protocol, session } from 'electron';
import { PROBE_FILE_BYTES, PROBE_SEED } from '../ipc-contract/probe-pattern.ts';
import { registerPerfHandlers } from './ipc/handlers/perf.ts';
import { createRegisterChannel } from './ipc/register.ts';
import { createSenderCheck } from './ipc/sender.ts';
import { writeProbeFile } from './probe/probe-file.ts';
import { createAppHandler } from './protocol/handler.ts';
import { nodeFilePort } from './protocol/files.ts';
import { createRootRegistry } from './protocol/roots.ts';
import { APP_ORIGIN, APP_SCHEME, registerSchemePrivileges } from './protocol/scheme.ts';
import { applyLockdown } from './security/lockdown.ts';
import { applySwitches } from './security/switches.ts';
import {
  readSpikeRequest,
  SPIKE_PAGES,
  waitForPageResult,
  writeSpikeOutput,
  type SpikeRequest,
} from './spike/run-spike.ts';
import { timeRanges } from './spike/source-comparison.ts';
import { createMainWindow } from './window/create-window.ts';

/** The second scheme of the S-03 comparison; registered in a spike build only. */
const SOURCE_SCHEME = 'probesrc';
const spikeBuild = import.meta.env.MODE === 'spike';

/** The renderer build: `out/renderer` beside `out/main`, inside the ASAR archive when packaged. */
const bundleDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'renderer');
/** The preload build, CommonJS because the window is sandboxed. */
const preloadPath = join(dirname(fileURLToPath(import.meta.url)), '..', 'preload', 'index.cjs');
/** When the process was created, in milliseconds since the Unix epoch. */
const processStartMs = process.getCreationTime() ?? Date.now() - process.uptime() * 1000;

/** The one application window, whose web contents alone may call a channel. */
let mainWindow: BrowserWindow | undefined;

/**
 * Serves the channels that have their handlers. The others get theirs with their tasks:
 * `settings:get`, `settings:set` and the `settings:changed` event in M00-T15, `app:getBuildInfo` in
 * M00-T17, `diagnostics:log` and `diagnostics:export` in M00-T20, `probe:begin`, `probe:sample` and
 * `probe:finish` in M00-T22. Until then Electron rejects such a call and the renderer gets
 * `ipc.handler-failed`.
 */
function registerIpc(): void {
  const register = createRegisterChannel({
    ipcMain,
    isAllowedSender: createSenderCheck(
      (contents) => mainWindow !== undefined && contents === mainWindow.webContents,
    ),
    // Channel and code only, never the payload (M0 plan 7.4). The diagnostics log is M00-T20.
    report: ({ channel, code }) => {
      console.warn(`ipc.rejected channel=${channel} code=${code}`);
    },
    validateResponses: import.meta.env.MODE !== 'production',
  });
  registerPerfHandlers(register, {
    processStartMs,
    now: Date.now,
    print: (line) => {
      console.log(line);
    },
  });
}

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

/** Runs one spike page in the window and writes its record for the launcher (spike builds only). */
async function runSpike(
  request: SpikeRequest,
  roots: ReturnType<typeof createRootRegistry>,
): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), 'miltiadis-spike-'));
  if (request.id === 'S-03') {
    await writeProbeFile(dir, PROBE_SEED, PROBE_FILE_BYTES);
    roots.mount('~probe', dir);
    protocol.registerSource(SOURCE_SCHEME, {
      routes: [{ match: { host: 'probe' }, source: { type: 'directory', root: dir } }],
    });
  }
  const url = `${APP_ORIGIN}${SPIKE_PAGES[request.id]}`;
  const window = createMainWindow(BrowserWindow, { preloadPath }, url);
  const page = await waitForPageResult(window.webContents, 120_000);
  const extra =
    request.id === 'S-03' && page?.outcome === 'pass'
      ? {
          ...(await timeRanges(
            (url, init) => net.fetch(url, init),
            `${APP_ORIGIN}/~probe/probe.bin`,
            'netFetchHandler',
          )),
          ...(await timeRanges(
            (url, init) => net.fetch(url, init),
            `${SOURCE_SCHEME}://probe/probe.bin`,
            'registerSource',
          )),
        }
      : {};
  await writeSpikeOutput(request, {
    id: request.id,
    page,
    extra,
    versions: {
      electron: process.versions.electron,
      chromium: process.versions.chrome,
      node: process.versions.node,
      v8: process.versions.v8,
      sqlite: process.versions['sqlite'] ?? 'unknown',
    },
  });
  await rm(dir, { recursive: true, force: true });
  app.exit(page?.outcome === 'pass' ? 0 : 1);
}

async function main(): Promise<void> {
  await app.whenReady();
  const roots = createRootRegistry();
  protocol.handle(
    APP_SCHEME,
    createAppHandler({
      bundleDir,
      roots,
      files: nodeFilePort,
      // Reason code and status only, never a path (M0 plan 4.5). The diagnostics log is M00-T20.
      report: ({ status, reason }) => {
        console.warn(`protocol.rejected status=${String(status)} reason=${reason}`);
      },
    }),
  );
  applyLockdown(app, session.defaultSession, {
    onBlocked: (url) => {
      let scheme = 'unparsable';
      try {
        scheme = new URL(url).protocol;
      } catch {
        // an unparsable URL is blocked all the same; the scheme is all that is logged
      }
      console.warn(`request.blocked scheme=${scheme}`);
    },
    extraLocalSchemes: spikeBuild ? [SOURCE_SCHEME] : [],
  });

  const spike = spikeBuild ? readSpikeRequest(process.argv) : null;
  if (spike !== null) {
    await runSpike(spike, roots);
    return;
  }
  registerIpc();
  mainWindow = createMainWindow(BrowserWindow, { preloadPath });
}

main().catch((error: unknown) => {
  console.error(error);
  app.exit(1);
});
