/**
 * The launch fixture: the application as a planner starts it, observed (M0 plan 10.5).
 *
 * @remarks
 * Owns: the launch of the packaged application with a throw-away user-data folder, the software-GL
 * switch of a machine without graphics, one whole page load under observation, what was refused or
 * went wrong in it, the clean quit, and the removal of what the launch wrote.
 * Does not own: finding the application (`artefact.ts`), the gestures (`touch.ts`) or the
 * expectations (the specs).
 * Runs in: Node 24 (Playwright's runner).
 *
 * Playwright attaches after the application has started, so what it printed or asked for in between
 * is not seen. The fixture therefore waits for the first load and loads the page a second time with
 * every listener in place: that second load is observed from its first request, and main prints its
 * `READY` line again.
 *
 * `electron.launch` of Playwright 1.65 does not return when it attaches to the window while its first
 * document is committing: `Page.getFrameTree` still shows the empty one and no `Page.frameNavigated`
 * follows. It happens to a few launches in a hundred. Without `executablePath` Playwright holds the
 * application back while it attaches; a packaged application cannot be held. Such a launch is made a
 * second time, once, only when the application printed that it had started, and the test is annotated.
 *
 * SECURITY: `--no-sandbox` is passed only as root on Linux (CI's container), by Playwright on this
 * fixture's word; the application never adds it.
 */
import { existsSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir, userInfo } from 'node:os';
import { join } from 'node:path';
import {
  _electron as electron,
  test as base,
  expect,
  type ConsoleMessage,
  type ElectronApplication,
  type Page,
} from '@playwright/test';
import { e2eExecutable } from './artefact.ts';
import { createTouch, type Touch } from './touch.ts';

/** How a project drives the application. */
export type InputMode = 'mouse' | 'touch';

/** The first frame of a map drawn in software on a busy runner can take a while. */
const START_MS = 30_000;

/** A launch that attaches takes a few seconds at most; one that has not by then never will. */
const ATTACH_MS = 20_000;

/** True where the map is drawn in software: CI's runners, or Linux without a graphics device. */
export const SOFTWARE_GL =
  process.env['CI'] === 'true' || (process.platform === 'linux' && !existsSync('/dev/dri'));

/** What a load must not have produced. */
export interface Problems {
  /** Refusals of the content security policy. */
  readonly violations: readonly string[];
  /** Requests that the application cancelled (`request.blocked`; `net.blocked` in the plan). */
  readonly blocked: readonly string[];
  /** Everything else: uncaught errors, console errors and refusals that main prints. */
  readonly errors: readonly string[];
}

/** Lines of main's output that are errors. */
const MAIN_ERRORS: readonly RegExp[] = [
  /^(protocol\.rejected|ipc\.rejected|build\.manifest-invalid)\b/,
  /^storage\.rebuilt|^storage\.\w+ .*ok=false/,
  /Uncaught|Unhandled|JavaScript error occurred|error\.uncaught/,
  // The `diagnostics` channels get their handlers in M00-T20; this exception goes with them.
  /Error occurred in handler for (?!'diagnostics:log')/,
];

/** A running application and its one window. */
export interface Shell {
  readonly app: ElectronApplication;
  readonly page: Page;
  /** The touch screen of the window; only in a launch by touch. */
  readonly touch: () => Touch;
  /** What main has printed since Playwright attached. */
  readonly output: () => string;
  readonly problems: () => Promise<Problems>;
  /** Quits as the system would ask it to, and expects exit status 0. */
  readonly quit: () => Promise<void>;
}

/** What a launch may differ in. */
export interface LaunchOptions {
  readonly softwareGl?: boolean;
  readonly input?: InputMode;
  /** Another packaged application than the end-to-end one (the spike build). */
  readonly executable?: string;
}

/**
 * Launches, and once more when Playwright did not attach to an application that had started: its call
 * log holds the line that only a drawn map prints, or, where no map can be drawn, the database's.
 */
async function attached(
  launchOptions: NonNullable<Parameters<typeof electron.launch>[0]>,
  drawsAMap: boolean,
): Promise<ElectronApplication> {
  const options = { ...launchOptions, timeout: ATTACH_MS };
  try {
    return await electron.launch(options);
  } catch (error) {
    const started = drawsAMap ? /\[out\] READY \d+/ : /\[out\] storage\.opened ok=true/;
    if (!(error instanceof Error && error.name === 'TimeoutError' && started.test(error.message))) {
      throw error;
    }
    const description = 'Playwright did not attach to the started application; launched again';
    base.info().annotations.push({ type: 'relaunch', description });
    console.warn(`e2e: ${description}`);
    return electron.launch(options);
  }
}

/** Waits until the shell shows its map, drawn, or the message that stands in its place. */
async function settled(page: Page): Promise<void> {
  await expect(page.locator('[data-zoom-milli]').or(page.getByRole('alert'))).toBeVisible({
    timeout: START_MS,
  });
}

/** Policy violations of the current document, those from before this call included. */
const reported = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const observer = new ReportingObserver(() => undefined, {
      types: ['csp-violation'],
      buffered: true,
    });
    observer.observe();
    const reports = observer.takeRecords();
    observer.disconnect();
    return reports.map((report) => JSON.stringify(report.body));
  });

async function start(
  folder: string,
  options: Required<Omit<LaunchOptions, 'executable'>> & { readonly executable: string },
  running: ElectronApplication[],
): Promise<Shell> {
  const userData = join(folder, 'user-data');
  const env: Record<string, string> = {};
  for (const [name, value] of Object.entries(process.env)) {
    if (value !== undefined) env[name] = value;
  }
  // On Linux, so that nothing of Chromium's lands in the real configuration and cache folders.
  env['XDG_CONFIG_HOME'] = join(folder, 'config');
  env['XDG_CACHE_HOME'] = join(folder, 'cache');
  const root = process.platform === 'linux' && userInfo().uid === 0;
  const app = await attached(
    {
      executablePath: options.executable,
      args: [
        `--user-data-dir=${userData}`,
        ...(options.softwareGl ? ['--enable-unsafe-swiftshader'] : []),
      ],
      env,
      chromiumSandbox: !root,
    },
    options.softwareGl || !SOFTWARE_GL,
  );
  running.push(app);
  const child = app.process();
  let output = '';
  for (const stream of [child.stdout, child.stderr]) {
    stream?.on('data', (text: Buffer) => (output += text.toString('utf8')));
  }
  const exited = new Promise<number | null>((resolve) => child.once('exit', resolve));

  const page = await app.firstWindow();
  const used = await app.evaluate(({ app: main }) => main.getPath('userData'));
  expect(realpathSync.native(used), 'the throw-away user-data folder is the one in use').toBe(
    realpathSync.native(userData),
  );
  const consoleErrors: string[] = [];
  const note = (message: ConsoleMessage): void => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  };
  page.on('console', note);
  page.on('pageerror', (error) => consoleErrors.push(`${error.name}: ${error.message}`));
  const touch = options.input === 'touch' ? await createTouch(page) : undefined;

  await settled(page);
  for (const message of await page.consoleMessages({ filter: 'all' })) note(message);
  const firstViolations = await reported(page);
  await page.reload();
  await settled(page);

  return {
    app,
    page,
    touch() {
      if (touch === undefined) throw new Error('e2e: this launch has no touch screen');
      return touch;
    },
    output: () => output,
    async problems() {
      const lines = output.split(/\r?\n/);
      const policy = /csp\.violation|Content Security Policy/i;
      return {
        violations: [
          ...firstViolations,
          ...(await reported(page)),
          ...consoleErrors.filter((text) => policy.test(text)),
        ],
        blocked: lines.filter((line) => line.startsWith('request.blocked')),
        errors: [
          ...consoleErrors.filter((text) => !policy.test(text)),
          ...lines.filter((line) => MAIN_ERRORS.some((pattern) => pattern.test(line))),
        ],
      };
    },
    async quit() {
      await app.close();
      expect(await exited, 'exit status after a quit').toBe(0);
      running.splice(running.indexOf(app), 1);
    },
  };
}

/** Playwright's `test` with a project's input mode and the launch of the application. */
export const test = base.extend<{
  input: InputMode;
  /** Every launch of one test shares one user-data folder, so a setting can be seen to persist. */
  launch: (options?: LaunchOptions) => Promise<Shell>;
}>({
  input: ['mouse', { option: true }],
  launch: async ({ input }, use) => {
    // The long name: Windows gives a temporary folder in its 8.3 form.
    const folder = realpathSync.native(mkdtempSync(join(tmpdir(), 'miltiadis-e2e-')));
    const running: ElectronApplication[] = [];
    await use((options = {}) =>
      start(
        folder,
        {
          softwareGl: options.softwareGl ?? SOFTWARE_GL,
          input: options.input ?? input,
          executable: options.executable ?? e2eExecutable(),
        },
        running,
      ),
    );
    // What a failed test left running; a quit that hangs is ended.
    for (const app of running) {
      const child = app.process();
      const force = setTimeout(() => child.kill('SIGKILL'), 10_000);
      await app.close().catch(() => undefined);
      clearTimeout(force);
    }
    // Chromium's child processes may still be writing for a moment after the main process has ended.
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  },
});

export { expect };
