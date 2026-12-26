/**
 * The options of the hidden window that reads PDF files (M15-T05).
 *
 * @remarks
 * Owns: the options object, so a unit test can read it and assert each value.
 * Does not own: creating the window (`pdf-window.ts`).
 * Runs in: Electron main.
 */
import type { BrowserWindowConstructorOptions, Session } from 'electron';

/** The options, over the session of the window. */
export function pdfWindowOptions(session: Session): BrowserWindowConstructorOptions {
  return {
    show: false,
    title: 'Miltiadis',
    webPreferences: {
      session,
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
      // A hidden window would draw at the pace of a clock.
      backgroundThrottling: false,
    },
  };
}
