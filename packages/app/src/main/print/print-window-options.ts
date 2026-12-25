/**
 * The options of the hidden window for printing (ADR-0083).
 *
 * @remarks
 * Owns: the options object, so a unit test can read it and assert each value.
 * Does not own: creating the window (`print-window.ts`).
 * Runs in: Electron main.
 */
import type { BrowserWindowConstructorOptions, Session } from 'electron';

/** The options, over the session of the window. */
export function printWindowOptions(session: Session): BrowserWindowConstructorOptions {
  return {
    show: false,
    title: 'Miltiadis',
    webPreferences: {
      session,
      javascript: false,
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
      navigateOnDragDrop: false,
      experimentalFeatures: false,
    },
  };
}
