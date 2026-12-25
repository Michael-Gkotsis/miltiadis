import diagnosticsPanel from './locales/en/diagnostics-panel.json';
import errors from './locales/en/errors.json';
import layersPanel from './locales/en/layers-panel.json';
import mapCanvas from './locales/en/map-canvas.json';
import measure from './locales/en/measure.json';
import addHeights from './locales/en/add-heights.json';
import newPack from './locales/en/new-pack.json';
import openPack from './locales/en/open-pack.json';
import perfOverlay from './locales/en/perf-overlay.json';
import shell from './locales/en/shell.json';
import statusBar from './locales/en/status-bar.json';
import terrainPack from './locales/en/terrain-pack.json';
import terrainTools from './locales/en/terrain-tools.json';
import toggleLayers from './locales/en/toggle-layers.json';

/** The English messages by namespace, one per slice (STD-I18N-02); the one complete language. */
export const EN = {
  shell,
  'map-canvas': mapCanvas,
  errors,
  'diagnostics-panel': diagnosticsPanel,
  'perf-overlay': perfOverlay,
  'add-heights': addHeights,
  'new-pack': newPack,
  'open-pack': openPack,
  'terrain-pack': terrainPack,
  'layers-panel': layersPanel,
  'toggle-layers': toggleLayers,
  'status-bar': statusBar,
  measure,
  'terrain-tools': terrainTools,
} as const;
