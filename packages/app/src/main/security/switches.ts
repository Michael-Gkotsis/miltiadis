/**
 * Chromium command-line switches that main sets before `ready`.
 *
 * @remarks
 * Owns: the one list of switches the application sets itself.
 * Does not own: the check launchers' own flags (`--no-sandbox` for a run as root and
 * `--enable-unsafe-swiftshader`, passed on the command line by the canaries, the journeys and the
 * smoke start only, M0 plan 1.4 row 11).
 * Runs in: Electron main.
 *
 * SECURITY: the filter of the session (`lockdown.ts`) does not see every way out: a page's
 * `dns-prefetch` asks a resolver, and WebRTC opens sockets of its own. The first two switches close them below
 * the filter, with the WebRTC policy of `lockdown.ts`. Every host name resolves to nothing, and every
 * connection goes to a proxy that does not exist; a set proxy also keeps the system's proxy settings,
 * their script and its discovery on the network out of the application. `app://` needs neither.
 * `pnpm tools offline` plants such requests in the release and fails when one reaches a socket.
 *
 * On a computer with two graphics cards the system may give a new program the one that saves power.
 * `force_high_performance_gpu` asks for the stronger one, which raised ground needs. It costs battery on
 * a laptop with two cards.
 *
 * Spike S-01 passed with the isolation headers alone, so the plan's fallback
 * (`enable-features=SharedArrayBuffer`) is not applied.
 */

/** The part of `app.commandLine` that this module uses. */
export interface CommandLine {
  appendSwitch(name: string, value?: string): void;
}

/** The switches the application sets. */
export const APP_SWITCHES: readonly (readonly [name: string, value?: string])[] = [
  ['host-resolver-rules', 'MAP * ~NOTFOUND'],
  ['proxy-server', 'http://127.0.0.1:9'],
  ['force_high_performance_gpu'],
];

/** Applies {@link APP_SWITCHES}; call before `ready`. */
export function applySwitches(commandLine: CommandLine): void {
  for (const [name, value] of APP_SWITCHES) {
    if (value === undefined) commandLine.appendSwitch(name);
    else commandLine.appendSwitch(name, value);
  }
}
