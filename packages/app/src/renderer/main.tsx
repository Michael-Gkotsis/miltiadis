/**
 * Renderer entry and composition root of the shell (M0 plan 2.7; STD-PAT-15).
 *
 * @remarks
 * Owns: the start order: Zod in `jitless` mode, the styles, the reporter, the graphics check, the map
 * host and React's root with its error callbacks (STD-REACT-09).
 * Does not own: what each part does (`app/`), or errors outside React, whose handlers come with the
 * diagnostics log (M00-T20).
 * Runs in: Electron renderer (sandboxed, no Node).
 */
// First: no schema may be made before it.
import './app/zod-jitless.ts';
import './app/styles/index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App.tsx';
import { refuseContextMenu } from './app/input-rules.ts';
import { loadMap } from './app/map-host/load-map.ts';
import { detectGraphics } from './app/map-host/detect-graphics.ts';
import { graphicsClassOf } from './app/map-host/graphics.ts';
import { createMapHost } from './app/map-host/host-store.ts';
import { createReport } from './app/report.ts';
import { createApi } from './shared/api/index.ts';

const api = createApi();
const report = createReport(api.diagnostics);
document.addEventListener('securitypolicyviolation', (event) => {
  report.policyViolation(event.effectiveDirective, event.blockedURI);
});
refuseContextMenu(document);

const host = createMapHost({
  check: () => {
    const graphics = detectGraphics();
    const graphicsClass = graphicsClassOf(graphics);
    report.graphicsChecked(graphicsClass, (graphics.strict ?? graphics.lenient)?.renderer ?? '');
    return graphicsClass;
  },
  loadMap: () => loadMap(api.perf),
  reportFailure: (error) => {
    report.error('map-load', error);
  },
});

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
    <App host={host} />
  </StrictMode>,
);
