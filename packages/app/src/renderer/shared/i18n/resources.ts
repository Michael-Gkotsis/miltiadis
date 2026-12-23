import diagnosticsPanel from './locales/en/diagnostics-panel.json';
import errors from './locales/en/errors.json';
import mapCanvas from './locales/en/map-canvas.json';
import perfOverlay from './locales/en/perf-overlay.json';
import shell from './locales/en/shell.json';

/** The English messages by namespace, one per slice (STD-I18N-02); the one complete language. */
export const EN = {
  shell,
  'map-canvas': mapCanvas,
  errors,
  'diagnostics-panel': diagnosticsPanel,
  'perf-overlay': perfOverlay,
} as const;
