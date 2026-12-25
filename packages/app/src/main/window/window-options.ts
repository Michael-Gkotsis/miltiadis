/**
 * The options of the application's window, the only one that is shown (STD-SEC-01; M0 plan 4.5, 11.1). The
 * hidden one for printing has its own (`print/print-window-options.ts`; ADR-0083).
 *
 * @remarks
 * Owns: the options object, so a unit test can read it and assert each value.
 * Does not own: creating the window (`create-window.ts`) or the content policy (`protocol/headers.ts`).
 * Runs in: Electron main.
 *
 * SECURITY: the renderer is sandboxed, isolated from the preload, and has no Node access, in the
 * window and in its workers. `devTools` is off in every build flavour (plan 11.2); `webSecurity`
 * stays on; no Blink feature is enabled; the spell checker is off because it downloads dictionaries.
 * A new option here is a security change and needs the owner.
 */
import type { BrowserWindowConstructorOptions } from 'electron';

/** The application ground colour (`bg` of the dark theme, docs/design/design-system/tokens.py), shown before the first paint. */
const BACKGROUND = '#0d1117';

/** What the options depend on. */
export interface WindowOptionsInput {
  /** Absolute path of the preload bundle; without it the window has no bridge. */
  readonly preloadPath?: string;
}

/** The options for the main window; created hidden, shown when the first frame is ready. */
export function windowOptions(input: WindowOptionsInput = {}): BrowserWindowConstructorOptions {
  return {
    width: 1280,
    height: 800,
    minWidth: 1280, // shared decisions 6.3
    minHeight: 720,
    show: false,
    title: 'Miltiadis',
    backgroundColor: BACKGROUND,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      spellcheck: false,
      devTools: false,
      safeDialogs: true,
      navigateOnDragDrop: false,
      experimentalFeatures: false,
      v8CacheOptions: 'bypassHeatCheck', // code cache for app:// from the first run (ADR-0041)
      ...(input.preloadPath === undefined ? {} : { preload: input.preloadPath }),
    },
  };
}
