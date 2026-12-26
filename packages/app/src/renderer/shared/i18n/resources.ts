import diagnosticsPanel from './locales/en/diagnostics-panel.json';
import errors from './locales/en/errors.json';
import perfOverlay from './locales/en/perf-overlay.json';
import shell from './locales/en/shell.json';

/**
 * The English messages by namespace, one per slice (STD-I18N-02), from which the keys are typed. Those of the
 * parts round the map come with their chunk (`resources-workspace.ts`), to keep the entry chunk small.
 */
export const EN = {
  shell,
  errors,
  'diagnostics-panel': diagnosticsPanel,
  'perf-overlay': perfOverlay,
} as const;
