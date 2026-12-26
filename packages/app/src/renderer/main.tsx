/**
 * Renderer entry and composition root of the shell (M0 plan 2.7; STD-PAT-15).
 *
 * @remarks
 * Owns: the start order: Zod in `jitless` mode, the styles, the reporter and the window's handlers, the
 * message catalogue and its language, the look, the graphics check, the map host and React's root with its
 * error callbacks (STD-REACT-09), the one kernel check, the one WebGPU probe (after the first map frame), the
 * frame ring and counter block, the overlay's setting, the store of the diagnostics dialog, the pack store,
 * the terrain client that follows it, the open project, the listening for main's background faults, and the
 * shortcuts of the developer surfaces.
 * Does not own: what each part does (`app/`).
 * Runs in: Electron renderer (sandboxed, no Node).
 */
// First: no schema may be made before it.
import './app/zod-jitless.ts';
import './app/styles/index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App.tsx';
import { followLook } from './app/follow-look.ts';
import { onShortcut, refuseContextMenu } from './app/input-rules.ts';
import { loadMap } from './app/map-host/load-map.ts';
import { createMapHost } from './app/map-host/host-store.ts';
import { showPack } from './app/map-host/show-pack.ts';
import { loadProject } from './app/workspace-slots.tsx';
import { openTerrain, terrainSettings } from './app/open-terrain.ts';
import { createBackgroundFaults } from './app/notices/background-faults.ts';
import { createReport, installWindowHandlers } from './app/report.ts';
import { createPackStore } from './entities/terrain-pack/index.ts';
import { createApi } from './shared/api/index.ts';
import { createOverlaySetting, lookSettingOf } from './shared/config/index.ts';
import { createGpuCheck } from './shared/gpu-probe/index.ts';
import { detectGraphics, graphicsClassOf } from './shared/graphics/index.ts';
import { createI18n, followLocale } from './shared/i18n/index.ts';
import { createKernelCheck } from './shared/kernels/index.ts';
import { createPerfStats } from './shared/perf/index.ts';
import { createTerrainClient } from './shared/worker-client/index.ts';
import { createDiagnostics } from './widgets/diagnostics-panel/index.ts';

const api = createApi();
const report = createReport(api.diagnostics);
installWindowHandlers(window, report);
refuseContextMenu(document);
// Before anything is drawn: main may tell of a fault as soon as the page has loaded.
const faults = createBackgroundFaults(api.diagnostics);
const diagnostics = createDiagnostics();
// The open terrain pack: the dialog writes it, and the map draws from it.
const packs = createPackStore();
onShortcut(window, 'diagnostics', diagnostics.open);
const overlay = createOverlaySetting(api.settings);
onShortcut(window, 'overlay', overlay.toggle);
const stats = createPerfStats();
const kernels = createKernelCheck({ onError: report.error, onFault: report.fault });
const gpu = createGpuCheck({
  onResult: report.gpuProbed,
  onError: report.error,
  onFault: report.fault,
});
// The heights of the open pack; its workers start with the first pack that has any.
const terrain = createTerrainClient({
  settings: () => terrainSettings(api.settings),
  onFault: report.fault,
});
openTerrain(terrain, packs);
// English until the stored language is read; the first frame does not wait for it.
const i18n = createI18n();
followLocale(i18n, api.settings, document.documentElement);
// Dark until the stored look is read.
const look = lookSettingOf(api.settings);
followLook(look, document.documentElement);

const host = createMapHost({
  check: () => {
    const graphics = detectGraphics();
    const graphicsClass = graphicsClassOf(graphics);
    report.graphicsChecked(graphicsClass, (graphics.strict ?? graphics.lenient)?.renderer ?? '');
    return graphicsClass;
  },
  loadMap: async () => {
    const [map, { regionOf }] = await Promise.all([
      loadMap(api.perf, look, stats, gpu.ensureWhenIdle),
      import('./features/region-packs/index.ts'),
    ]);
    // First the region: a pack that gives way to another one of it stays on the map.
    const region = regionOf({ api, packs });
    region.follow(map);
    showPack(map, packs, i18n, report, region.failed);
    // Its geodesy is not needed for the first frame.
    void import('./app/map-host/show-heights.ts').then(({ showHeights }) => {
      showHeights(map, terrain);
    });
    return map;
  },
  reportFailure: (error) => {
    report.error('map-load', error);
  },
});

const project = loadProject({ api, packs, terrain, host, i18n });

// A failed export is recorded by main (`ipc.rejected`); the message that offers it shows nothing more.
const exportDiagnostics = (): void => {
  void api.diagnostics.exportBundle();
};

const root = document.getElementById('root');
if (root === null) throw new Error('renderer.root-missing');
createRoot(root, {
  onCaughtError: (error) => {
    report.error('react-caught', error);
  },
  onUncaughtError: (error) => {
    report.error('react-uncaught', error);
  },
  onRecoverableError: (error) => {
    report.error('react-recoverable', error);
  },
}).render(
  <StrictMode>
    <App
      host={host}
      i18n={i18n}
      api={api}
      report={report}
      diagnostics={diagnostics}
      overlay={overlay}
      stats={stats}
      kernels={kernels}
      gpu={gpu}
      packs={packs}
      terrain={terrain}
      project={project}
      faults={faults}
      onExportDiagnostics={exportDiagnostics}
    />
  </StrictMode>,
);
