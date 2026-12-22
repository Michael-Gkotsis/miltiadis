/**
 * `pnpm package`: the application as a folder, and as an installer on request (M0 plan 7.9, 11.2).
 *
 * @remarks
 * Owns: the order of a package (kernels, electron-vite build, facts, staging, electron-builder, the
 * check of the result), the settings that are not product settings, the removal of Electron's sample
 * application, the `afterPack` step that writes the fuses, and the packaged spike build.
 * Does not own: the product settings (`packages/app/electron-builder.json`), the fuse values
 * (`fuses.ts`), the manifest (`build-manifest.ts`) or what a package must be (`check-fuses.ts`).
 * Runs in: Node 24 and 26 only. Builds for the system it runs on; unsigned; publishes nothing.
 *
 * The output of a flavour is `packages/app/out/package/<flavour>/`: `linux-unpacked/` or
 * `win-unpacked/`, and with `installer` the AppImage or the NSIS installer beside it. The first use of
 * an installer target downloads its tools from electron-builder's release page, each held to a SHA-256
 * value inside the locked `app-builder-lib` package.
 *
 * The runtime is the one that `packages/app/node_modules/electron/install.js` downloaded and checked;
 * electron-builder downloads no Electron.
 *
 * A packaged spike build is made only into a folder that the caller gives, under another name, product
 * name, application id and executable name, and without a manifest, so no release check accepts it.
 */
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { Arch, build, Platform, type AfterPackContext, type Configuration } from 'electron-builder';
import { runKernelsBuild } from '../kernels/build.ts';
import { manifestText, packageVersion, readBuildFacts, readKernels } from './build-manifest.ts';
import { checkArtefact } from './check-fuses.ts';
import { fuseTable, writeFuses, type Flavour, type FuseTable } from './fuses.ts';
import { stageApp } from './stage.ts';

/** The electron-builder name of the folder it unpacks into, per system. */
const UNPACKED: Partial<Record<NodeJS.Platform, string>> = {
  linux: 'linux-unpacked',
  win32: 'win-unpacked',
};

/** The downloaded Electron runtime of `packages/app`; throws when it is not there. */
function electronRuntime(appDir: string): { dist: string; version: string } {
  const electron = join(appDir, 'node_modules', 'electron');
  const dist = join(electron, 'dist');
  const version = packageVersion(electron);
  const versionFile = join(dist, 'version');
  if (!existsSync(versionFile) || readFileSync(versionFile, 'utf8').trim() !== version) {
    throw new Error(
      `package: the Electron ${version} runtime is not in ${dist}; run \`node packages/app/node_modules/electron/install.js\``,
    );
  }
  return { dist, version };
}

function step(result: { output: readonly string[]; status: number }): void {
  for (const line of result.output) console.log(line);
  if (result.status !== 0) throw new Error('package: the kernel build failed');
}

/** Runs `electron-vite build`; extra arguments go to it. */
export function buildApplication(root: string, args: readonly string[] = []): void {
  const appDir = join(root, 'packages', 'app');
  const vite = join(appDir, 'node_modules', 'electron-vite', 'bin', 'electron-vite.js');
  const result = spawnSync(process.execPath, [vite, 'build', ...args], {
    cwd: appDir,
    stdio: 'inherit',
    timeout: 300_000,
  });
  if (result.status !== 0) throw new Error('package: the electron-vite build failed');
}

/** The part of `app-builder-lib/out/toolsets/windows.js` that `useNsisDirectly` calls. */
interface WindowsToolsets {
  getMakeNsisPath(version: string): Promise<{ path: string }>;
}

/**
 * Makes electron-builder start `makensis.exe` itself, not the `makensis.cmd` around it.
 *
 * @remarks
 * `cross-spawn` 7.1 (which fixes CVE-2026-137199) passes quotes to a batch file in a form that
 * `makensis.exe` misreads, so every installer fails. electron-builder fixed it as here in pull request
 * 10676, for version 27 only. Remove this function with the upgrade to 27.
 */
async function useNsisDirectly(version: string): Promise<void> {
  const toolsets = createRequire(createRequire(import.meta.url).resolve('electron-builder'))(
    'app-builder-lib/out/toolsets/windows',
  ) as WindowsToolsets;
  // Downloads the bundle and checks its SHA-256 value on first use.
  const wrapper = await toolsets.getMakeNsisPath(version);
  const folder = join(dirname(wrapper.path), 'windows');
  if (!existsSync(join(folder, 'Bin', 'makensis.exe'))) {
    throw new Error(`package: no Bin/makensis.exe in the NSIS bundle ${folder}`);
  }
  process.env['ELECTRON_BUILDER_NSIS_DIR'] = folder;
}

interface BuilderRun {
  readonly staging: string;
  readonly out: string;
  readonly installer: boolean;
  readonly fuses: FuseTable;
  /** Settings laid over the product settings. */
  readonly override?: Configuration;
}

/** Runs electron-builder on a staging folder and returns the unpacked folder. */
async function runBuilder(root: string, run: BuilderRun): Promise<string> {
  const platform = process.platform;
  const unpacked = UNPACKED[platform];
  if (unpacked === undefined) throw new Error(`package: no package for ${platform}`);
  const appDir = join(root, 'packages', 'app');
  const electron = electronRuntime(appDir);
  const product = JSON.parse(
    readFileSync(join(appDir, 'electron-builder.json'), 'utf8'),
  ) as Configuration;

  // electron-builder removes these only from a runtime it unpacked itself. This runs before it
  // computes the ASAR integrity list for Windows, which would otherwise name the sample application.
  const afterExtract = (context: AfterPackContext): void => {
    rmSync(join(context.appOutDir, 'resources', 'default_app.asar'), { force: true });
    rmSync(join(context.appOutDir, 'version'), { force: true });
  };
  // Runs after electron-builder has renamed the executable, and before it edits its Windows resources.
  const afterPack = async (context: AfterPackContext): Promise<void> => {
    const { appOutDir, packager, electronPlatformName } = context;
    const executable =
      electronPlatformName === 'win32'
        ? `${packager.appInfo.productFilename}.exe`
        : (run.override?.linux ?? product.linux)?.executableName;
    await writeFuses(join(appOutDir, String(executable)), run.fuses);
  };

  // A project folder of its own around the staging folder. Its package.json names the package
  // manager, which electron-builder would otherwise guess from the environment.
  const project = dirname(run.staging);
  const { packageManager } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
    packageManager: string;
  };
  writeFileSync(
    join(project, 'package.json'),
    `${JSON.stringify({ name: 'miltiadis-package', private: true, packageManager })}\n`,
  );
  rmSync(run.out, { recursive: true, force: true });
  const installerTarget = platform === 'win32' ? 'nsis' : 'AppImage';
  const targets = run.installer ? ['dir', installerTarget] : ['dir'];
  if (run.installer && platform === 'win32') {
    const nsis = product.toolsets?.nsis;
    if (typeof nsis !== 'string')
      throw new Error('package: electron-builder.json pins no NSIS version');
    await useNsisDirectly(nsis);
  }
  await build({
    projectDir: project,
    targets: (platform === 'win32' ? Platform.WINDOWS : Platform.LINUX).createTarget(
      targets,
      Arch.x64,
    ),
    publish: 'never',
    config: {
      ...product,
      ...run.override,
      directories: { app: run.staging, output: run.out },
      electronDist: electron.dist,
      electronVersion: electron.version,
      afterExtract,
      afterPack,
    },
  });
  return join(run.out, unpacked);
}

/** A temporary folder under its long name (Windows gives the short form). */
const temporaryFolder = (prefix: string): string =>
  realpathSync.native(mkdtempSync(join(tmpdir(), prefix)));

/** What to package. */
export interface PackageRequest {
  readonly flavours: readonly Flavour[];
  /** Also make the installer of the release flavour. */
  readonly installer: boolean;
}

/** Builds once and packages each flavour; throws when a result fails its check. */
export async function packageApplication(root: string, request: PackageRequest): Promise<void> {
  const appDir = join(root, 'packages', 'app');
  step(runKernelsBuild(root, ['--check']));
  buildApplication(root);
  const facts = readBuildFacts(root);
  for (const flavour of request.flavours) {
    const temporary = temporaryFolder('miltiadis-stage-');
    try {
      const staging = join(temporary, 'app');
      stageApp(staging, {
        buildDir: join(appDir, 'out'),
        kernels: readKernels(root).path,
        name: 'miltiadis',
        productName: 'Miltiadis',
        version: facts.appVersion,
        manifest: manifestText(facts, flavour),
      });
      const out = join(appDir, 'out', 'package', flavour);
      const installer = request.installer && flavour === 'release';
      const folder = await runBuilder(root, {
        staging,
        out,
        installer,
        fuses: fuseTable(flavour),
      });
      const problems = await checkArtefact(folder, flavour);
      if (problems.length > 0) {
        throw new Error(`package: the ${flavour} package is wrong:\n${problems.join('\n')}`);
      }
      console.log(`package: ${flavour}, commit ${facts.commit}: ${folder}`);
      if (installer) console.log(`package: installer in ${out}`);
    } finally {
      rmSync(temporary, { recursive: true, force: true });
    }
  }
}

/**
 * Packages the spike build of `packages/app/out/spike` into `into`, with the fuses of `flavour` (the
 * end-to-end fuses let Playwright attach, spike S-06), and returns its executable.
 */
export async function packageSpikeBuild(
  root: string,
  into: string,
  flavour: Flavour = 'release',
): Promise<string> {
  const appDir = join(root, 'packages', 'app');
  const staging = join(into, 'app');
  mkdirSync(into);
  stageApp(staging, {
    buildDir: join(appDir, 'out', 'spike'),
    kernels: readKernels(root).path,
    name: 'miltiadis-spike',
    productName: 'MiltiadisSpike',
    version: packageVersion(appDir),
  });
  const folder = await runBuilder(root, {
    staging,
    // Not `out`: electron-builder leaves out of the archive what lies where its output folder does,
    // relative to the project folder.
    out: join(into, 'dist'),
    installer: false,
    fuses: fuseTable(flavour),
    override: {
      appId: 'gr.miltiadis.spike',
      productName: 'MiltiadisSpike',
      linux: { executableName: 'miltiadis-spike' },
    },
  });
  return join(folder, process.platform === 'win32' ? 'MiltiadisSpike.exe' : 'miltiadis-spike');
}
