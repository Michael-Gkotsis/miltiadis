/**
 * The launch fixture: the application as a planner starts it, observed (M0 plan 10.5).
 *
 * @remarks
 * Owns: the launch of the packaged application, or for a counter of the unpackaged build of
 * `pnpm build`, with a throw-away user-data folder, the software-GL
 * switch of a machine without graphics, one whole page load under observation, what was refused or
 * went wrong in it, the press and the drag by the project's input, the clean quit, the removal of what the
 * launch wrote, Chromium's network log of each start where `MILTIADIS_NETLOG_DIR` names a folder, and
 * closing the terrain pack dialog of a start, so that a journey begins at the map (a start that
 * opens the last pack again shows none).
 * Does not own: finding the application (`artefact.ts`), the gestures (`touch.ts`), the expectations
 * (the specs) or the scan of the network logs (`pnpm test:e2e`, in `@miltiadis/tools`, after the run).
 * Runs in: Node 24 (Playwright's runner).
 *
 * Playwright attaches after the application has started, so what it printed or asked for in between
 * is not seen. The fixture therefore waits for the first load and loads the page a second time with
 * every listener in place: that second load is observed from its first request, and main prints its
 * `READY` line again.
 *
 * Playwright attaches once the window has loaded (`attach.ts` says why).
 *
 * SECURITY: `--no-sandbox` is passed only as root on Linux (a container that runs as root), by
 * Playwright on this fixture's word; the application never adds it.
 */
import { existsSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir, userInfo } from 'node:os';
import { basename, join } from 'node:path';
import {
  _electron as electron,
  test as base,
  expect,
  type ConsoleMessage,
  type ElectronApplication,
  type Locator,
  type Page,
  type Request,
} from '@playwright/test';
import type { Bridge } from '../../src/preload/bridge.ts';
import { launchLoaded } from './attach.ts';
import { e2eExecutable } from './artefact.ts';
import { createTouch, type Point, type Touch } from './touch.ts';

/** The main entry of the build of `pnpm build`, which Electron starts as it starts a package's. */
const BUILT_MAIN = join(import.meta.dirname, '../../out/main/index.js');

/** The Electron runtime of the package, which in Node is the path of its executable. */
const electronBinary = (): string => createRequire(import.meta.url)('electron') as string;

/** How a project drives the application. */
export type InputMode = 'mouse' | 'touch';

/** The first frame of a map drawn in software on a busy machine can take a while. */
const START_MS = 30_000;

/** A start takes a few seconds at most, on a busy machine too. */
const ATTACH_MS = 20_000;

/** True where the map is drawn in software: with `CI=true`, or Linux without a graphics device. */
export const SOFTWARE_GL =
  process.env['CI'] === 'true' || (process.platform === 'linux' && !existsSync('/dev/dri'));

/** What a load must not have produced. */
export interface Problems {
  /** Refusals of the content security policy. */
  readonly violations: readonly string[];
  /** Requests that the application cancelled (`net.blocked`). */
  readonly blocked: readonly string[];
  /** Everything else: uncaught errors, console errors and refusals that main prints. */
  readonly errors: readonly string[];
}

/** Lines of main's output that are errors. */
const MAIN_ERRORS: readonly RegExp[] = [
  /^(protocol\.rejected|ipc\.rejected|build\.manifest-invalid)\b/,
  /^diagnostics\.(write-failed|refused)\b/,
  /^storage\.rebuilt|^storage\.\w+ .*ok=false/,
  /Uncaught|Unhandled|JavaScript error occurred|error\.uncaught/,
  /Error occurred in handler for /,
];

/** A running application and its one window. */
export interface Shell {
  readonly app: ElectronApplication;
  readonly page: Page;
  /** The touch screen of the window; only in a launch by touch. */
  readonly touch: () => Touch;
  /** A click in a launch by mouse, a tap in one by touch. */
  readonly press: (target: Locator) => Promise<void>;
  /** The same press at a point of the window, such as a place on the map. */
  readonly pressAt: (at: Point) => Promise<void>;
  /** A drag from one point of the window to another: the left button, or one finger. */
  readonly drag: (from: Point, to: Point) => Promise<void>;
  /** The user-data folder of this launch, which every launch of one test shares. */
  readonly userData: string;
  /** What main has printed since Playwright attached. */
  readonly output: () => string;
  readonly problems: () => Promise<Problems>;
  /** Quits as the system would ask it to, and expects exit status 0. */
  readonly quit: () => Promise<void>;
  /**
   * Ends the application at once and asks nothing of it: no window is told and nothing is saved on the way
   * out. A signal would do the same, but could cut the network log of the start short, and a start whose
   * log is not whole counts as not watched. Writes that are cut short are the unit tests' part.
   */
  readonly crash: () => Promise<void>;
}

/** What a launch may differ in. */
export interface LaunchOptions {
  readonly softwareGl?: boolean;
  readonly input?: InputMode;
  /** More switches of the application, such as the probe's cap of an end-to-end build. */
  readonly switches?: readonly string[];
  /** True for a start that opens the last terrain pack again, so that no dialog is to be closed. */
  readonly reopensPack?: boolean;
  /**
   * True to start the build of `pnpm build` with the Electron runtime, so that a counter gate needs
   * no package.
   */
  readonly unpackaged?: boolean;
}

/** Waits until the shell shows its map, drawn, or the message that stands in its place. */
async function settled(page: Page): Promise<void> {
  await expect(page.locator('[data-zoom-milli]').or(page.getByRole('alert'))).toBeVisible({
    timeout: START_MS,
  });
}

/**
 * Waits for the kernel self-test of an overlay that is shown from the start: a reload would abort its
 * fetch, which the application then rightly reports as an error.
 */
async function overlayDone(page: Page): Promise<void> {
  const setting = await page.evaluate(() =>
    // SAFETY: the preload puts the bridge on every page of the application.
    (window as unknown as { bridge: Bridge }).bridge.settings.get('dev.overlay.visible'),
  );
  if (JSON.stringify(setting) !== JSON.stringify({ ok: true, value: { value: true } })) return;
  await expect(
    page.getByRole('region', { name: /^(Performance overlay|Ένδειξη επιδόσεων)$/ }),
  ).toContainText(/self-test (pass|fail)|έλεγχος (εντάξει|απέτυχε)/);
}

/**
 * Closes the "Open terrain pack" dialog, which stands over the map at a start with no pack to open
 * again, as every start of these journeys is. The launch does it; a test that loads the page again
 * calls it once the map is there.
 */
export async function closePackDialog(page: Page): Promise<void> {
  // Asked for only where there is a map: the message that stands in its place has no dialog.
  if ((await page.locator('[data-zoom-milli]').count()) === 0) return;
  // In the language of the start: the startup journey leaves the application in Greek.
  const dialog = page.getByRole('dialog', {
    name: /^(Open terrain pack|Άνοιγμα πακέτου εδάφους)$/,
  });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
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

/** Follows the reads of the pack's files from now on, and says whether any is under way. */
function followPackReads(page: Page): () => boolean {
  const underWay = new Set<Request>();
  const end = (request: Request): void => void underWay.delete(request);
  page.on('request', (request) => {
    if (request.url().includes('/~pack/')) underWay.add(request);
  });
  page.on('requestfinished', end);
  page.on('requestfailed', end);
  return () => underWay.size > 0;
}

/**
 * Waits until the pack that this start opened again is drawn whole and no read of it is under way: a
 * reload would abort the read, which the application then rightly reports as an error. The first whole
 * picture is not the end of the reads: the map reads ahead from then on, and a panel that opens beside
 * it changes what it shows.
 */
async function packDrawn(page: Page, isReading: () => boolean): Promise<void> {
  await expect
    .poll(() => page.evaluate(() => performance.getEntriesByName('pack-open', 'measure').length))
    .toBeGreaterThan(0);
  let quietPolls = 0;
  await expect
    .poll(() => (quietPolls = isReading() ? 0 : quietPolls + 1), { intervals: [50] })
    .toBeGreaterThan(4);
}

async function start(
  folder: string,
  options: Required<LaunchOptions> & {
    readonly executable: string;
    /** Where Chromium writes its network log; it is complete once the application has quit. */
    readonly netLog: string | undefined;
  },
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
  const launchWith = (switches: readonly string[]): Promise<ElectronApplication> =>
    electron.launch({
      executablePath: options.executable,
      args: [
        ...switches,
        `--user-data-dir=${userData}`,
        ...(options.softwareGl ? ['--enable-unsafe-swiftshader'] : []),
        ...(options.netLog === undefined ? [] : [`--log-net-log=${options.netLog}`]),
        ...options.switches,
      ],
      env,
      chromiumSandbox: !root,
      timeout: ATTACH_MS,
    });
  // Playwright holds an unpackaged application back by itself (`attach.ts`).
  const app = options.unpackaged
    ? await launchWith([BUILT_MAIN])
    : await launchLoaded(launchWith, ATTACH_MS);
  running.push(app);
  const child = app.process();
  let output = '';
  for (const stream of [child.stdout, child.stderr]) {
    stream?.on('data', (text: Buffer) => (output += text.toString('utf8')));
  }
  const exited = new Promise<number | null>((resolve) => child.once('exit', resolve));

  const page = await app.firstWindow();
  const isReadingPack = followPackReads(page);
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
  // Before the overlay is looked for: a modal dialog hides what is behind it.
  if (!options.reopensPack) await closePackDialog(page);
  await overlayDone(page);
  if (options.reopensPack) await packDrawn(page, isReadingPack);
  await page.reload();
  await settled(page);
  if (!options.reopensPack) await closePackDialog(page);

  const pressAt = async (at: Point): Promise<void> => {
    if (touch === undefined) await page.mouse.click(at.x, at.y);
    else await touch.tap(at);
  };

  return {
    app,
    page,
    userData,
    pressAt,
    async press(target) {
      if (touch === undefined) {
        await target.click();
        return;
      }
      // Waits, as a click does, until the target is enabled, stands still and is not covered.
      await target.click({ trial: true });
      const box = await target.boundingBox();
      if (box === null) throw new Error('e2e: nothing to tap');
      await pressAt({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
    },
    async drag(from, to) {
      if (touch !== undefined) {
        await touch.drag(from, to);
        return;
      }
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(to.x, to.y, { steps: 10 });
      await page.mouse.up();
    },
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
        blocked: lines.filter((line) => line.startsWith('net.blocked')),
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
    async crash() {
      running.splice(running.indexOf(app), 1);
      // The answer may not come any more.
      await app
        .evaluate(({ app: main }) => {
          main.exit(1);
        })
        .catch(() => undefined);
      expect(await exited, 'exit status after a crash').toBe(1);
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
  launch: async ({ input }, use, testInfo) => {
    const netLogs = process.env['MILTIADIS_NETLOG_DIR'];
    let starts = 0;
    const netLog = (): string | undefined => {
      starts += 1;
      const name = `${basename(testInfo.file, '.ts')}-${testInfo.project.name}-${testInfo.testId}`;
      return netLogs === undefined ? undefined : join(netLogs, `${name}-${String(starts)}.json`);
    };
    // The long name: Windows gives a temporary folder in its 8.3 form.
    const folder = realpathSync.native(mkdtempSync(join(tmpdir(), 'miltiadis-e2e-')));
    const running: ElectronApplication[] = [];
    await use((options = {}) =>
      start(
        folder,
        {
          softwareGl: options.softwareGl ?? SOFTWARE_GL,
          input: options.input ?? input,
          executable: options.unpackaged === true ? electronBinary() : e2eExecutable(),
          switches: options.switches ?? [],
          reopensPack: options.reopensPack ?? false,
          unpackaged: options.unpackaged ?? false,
          netLog: netLog(),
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
