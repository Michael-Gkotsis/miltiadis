/**
 * Creating the main window and loading the application page.
 *
 * @remarks
 * Owns: the `BrowserWindow` construction from `windowOptions()` and the load of `app://bundle/index.html`.
 * Does not own: the options (`window-options.ts`), the scheme (`protocol/`), the lock-down
 * (`security/`) or recording a failed load (the composition root).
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
  input: WindowOptionsInput,
  onLoadFailed: (error: unknown) => void,
  url: string = DEFAULT_PAGE,
): BrowserWindow {
  const window = new Window(windowOptions(input));
  window.once('ready-to-show', () => {
    window.show();
  });
  window.loadURL(url).catch(onLoadFailed);
  return window;
}
