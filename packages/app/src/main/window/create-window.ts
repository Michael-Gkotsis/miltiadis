/**
 * Creating the main window and loading the application page.
 *
 * @remarks
 * Owns: the `BrowserWindow` construction from `windowOptions()` and the load of `app://bundle/index.html`.
 * Does not own: the options (`window-options.ts`), the scheme (`protocol/`) or the lock-down (`security/`).
 * Runs in: Electron main.
 */
import type { BrowserWindow, BrowserWindowConstructorOptions } from 'electron';
import { APP_ORIGIN } from '../protocol/scheme.ts';
import { windowOptions, type WindowOptionsInput } from './window-options.ts';

/** The constructor of Electron's `BrowserWindow`, as far as the composition root needs it. */
export type WindowFactory = new (options: BrowserWindowConstructorOptions) => BrowserWindow;

/** The page the window shows; spikes name another path under the same origin. */
export const DEFAULT_PAGE = `${APP_ORIGIN}/index.html`;

/** Creates the hidden window, loads `url`, and shows the window when it is ready. */
export function createMainWindow(
  Window: WindowFactory,
  input: WindowOptionsInput = {},
  url: string = DEFAULT_PAGE,
): BrowserWindow {
  const window = new Window(windowOptions(input));
  window.once('ready-to-show', () => {
    window.show();
  });
  window.loadURL(url).catch((error: unknown) => {
    // The diagnostics log is M00-T20; until then the console is the only place.
    console.error('window.load failed', error);
  });
  return window;
}
