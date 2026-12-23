/**
 * What a launcher of the application adds on a build machine: the flags a container or a machine
 * without graphics needs, and a display when there is none.
 *
 * @remarks
 * Owns: `--no-sandbox` for root, the software-GL flag, and running under `xvfb-run`.
 * Does not own: what is launched (`smoke.ts`, `../spikes/electron-spike.ts`). The application itself
 * never adds these.
 * Runs in: Node 24 and 26 only.
 *
 * SECURITY: `--no-sandbox` is passed only as root on Linux (a cloud container), where Chromium's process
 * sandbox cannot start. The window option `sandbox: true` is a separate setting and stays on.
 */
import { spawnSync } from 'node:child_process';
import { userInfo } from 'node:os';

/** The flags for this machine; `softwareGl` allows drawing without a graphics processor. */
export function launchFlags(softwareGl: boolean): string[] {
  const root = process.platform === 'linux' && userInfo().uid === 0;
  return [
    ...(root ? ['--no-sandbox'] : []),
    ...(softwareGl ? ['--enable-unsafe-swiftshader'] : []),
  ];
}

/** `command` as it is, or under `xvfb-run` on Linux without a display. */
export function withDisplay(command: string, args: readonly string[]): [string, string[]] {
  const needed =
    process.platform === 'linux' &&
    (process.env['DISPLAY'] ?? '') === '' &&
    spawnSync('xvfb-run', ['--help'], { timeout: 10_000 }).error === undefined;
  return needed ? ['xvfb-run', ['-a', command, ...args]] : [command, [...args]];
}
