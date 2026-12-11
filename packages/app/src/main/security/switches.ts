/**
 * Chromium command-line switches that main sets before `ready`.
 *
 * @remarks
 * Owns: the one list of switches the application sets itself.
 * Does not own: the CI launcher's own flags (`--no-sandbox` for a root container and
 * `--enable-unsafe-swiftshader`, passed on the command line by `pnpm spike` and the CI jobs only,
 * M0 plan 1.4 row 11).
 * Runs in: Electron main.
 *
 * No switch is needed at M0: spike S-01 passed with the isolation headers alone, so the plan's
 * fallback (`enable-features=SharedArrayBuffer`) is not applied.
 */

/** The part of `app.commandLine` that this module uses. */
export interface CommandLine {
  appendSwitch(name: string, value?: string): void;
}

/** The switches the application sets: none. Kept as the one place to add a proven one. */
export const APP_SWITCHES: readonly (readonly [name: string, value?: string])[] = [];

/** Applies {@link APP_SWITCHES}; call before `ready`. */
export function applySwitches(commandLine: CommandLine): void {
  for (const [name, value] of APP_SWITCHES) {
    if (value === undefined) commandLine.appendSwitch(name);
    else commandLine.appendSwitch(name, value);
  }
}
