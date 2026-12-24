/**
 * Running Playwright on the end-to-end suite: `pnpm test:e2e`, and the spikes that need a driver
 * (M0 plan 7.9, 10.4, 10.5).
 *
 * @remarks
 * Owns: starting the Playwright runner of `packages/app` on its configuration, under Xvfb when there
 * is no display.
 * Does not own: the configuration, the fixtures or the specs (`packages/app/e2e/`), or the package
 * that the journeys drive (`../release/package.ts`; nothing is built here).
 * Runs in: Node 24 and 26 only.
 */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { withDisplay } from '../release/launch.ts';

/**
 * Runs `playwright test` with `args`, its output on this process's, and returns the exit status.
 * `env` is added to the runner's environment.
 */
export function runPlaywright(
  root: string,
  args: readonly string[],
  env: Readonly<Record<string, string>> = {},
): number {
  const app = join(root, 'packages', 'app');
  const [command, commandArgs] = withDisplay(process.execPath, [
    join(app, 'node_modules', '@playwright', 'test', 'cli.js'),
    'test',
    '--config',
    join(app, 'e2e', 'playwright.config.ts'),
    ...args,
  ]);
  const result = spawnSync(command, commandArgs, {
    cwd: root,
    env: { ...process.env, ...env },
    stdio: 'inherit',
    // Only for a run that hangs. The R-1000 bench is timed and takes about 14 minutes on any machine.
    timeout: 1_800_000,
  });
  if (result.error !== undefined) throw new Error(`playwright: ${result.error.message}`);
  return result.status ?? 1;
}
