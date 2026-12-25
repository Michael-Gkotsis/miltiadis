/**
 * `pnpm package`: the application as a folder, and as an installer on request (M0 plan 7.9, 11.2).
 *
 * @remarks
 * Owns: the order of a package (kernels, electron-vite build, the check of what the bundler took, facts,
 * staging, electron-builder, the notices beside the program, the GDAL beside the archive, the check of the
 * result), the settings that are not product settings, the removal of Electron's sample application, the
 * `afterPack` step that writes the fuses, and the packaged spike build.
 * Does not own: the product settings (`packages/app/electron-builder.json`), the icons
 * (`packages/app/build/`), the fuse values (`fuses.ts`), the manifest (`build-manifest.ts`), what a package
 * must be (`check-fuses.ts`) or the notices (`../licences/`).
 * Runs in: Node 24 and 26 only. Builds for the system it runs on, or on Linux for Windows
 * (`cross-windows.ts`); unsigned; publishes nothing.
 *
 * The output of a flavour is `packages/app/out/package/<flavour>/`: `linux-unpacked/` or `win-unpacked/`, and
 * with `installer` what people get: the AppImage and the Debian package (`deb.ts`), or the NSIS installer and
 * the portable zip. The first use of an installer target downloads its tools from electron-builder's release
 * page, each held to a SHA-256 value inside the locked `app-builder-lib` package.
 *
 * The runtime is the one that `packages/app/node_modules/electron/install.js` downloaded and checked,
 * or the Windows one from the same source; electron-builder downloads no Electron.
 *
 * A packaged spike build is made only into a folder that the caller gives, under another name, product
 * name, application id and executable name, and without a manifest, so no release check accepts it.
 */
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { Arch, build, Platform, type AfterPackContext, type Configuration } from 'electron-builder';
import { runKernelsBuild } from '../kernels/build.ts';
import { NOTICES_NAME, NOTICES_PATH } from '../licences/notices.ts';
import { runDecodersBuild } from '../decoders/build.ts';
import { bundleProblems } from '../licences/report.ts';
import { shippedPackages } from '../licences/shipped.ts';
import {
  manifestText,
  packageVersion,
  readBuildFacts,
  readCommitSeconds,
} from './build-manifest.ts';
import { checkArtefact } from './check-fuses.ts';
import { readUninstallerWithoutWine, windowsRuntime } from './cross-windows.ts';
import { debProblems, writeDeb, type DebRequest } from './deb.ts';
import { fuseTable, writeFuses, type Flavour, type FuseTable } from './fuses.ts';
import { GDAL_FOLDER, gdalListText, gdalSet } from './gdal-set.ts';
import { stageApp } from './stage.ts';

/** A system that a package is made for. */
export type PackageSystem = 'linux' | 'win32';

/** The electron-builder name of the folder it unpacks into, per system. */
const UNPACKED = { linux: 'linux-unpacked', win32: 'win-unpacked' } as const;
/** What electron-builder makes of what people install, per system. The Debian package is made by `deb.ts`. */
const INSTALLED = { linux: [], win32: ['nsis'] } as const;
/** The forms that need no installing, made only when asked for. */
const PORTABLE = { linux: ['AppImage'], win32: ['zip'] } as const;

/** The system this runs on; throws where no package can be made. */
function ownSystem(): PackageSystem {
  const { platform } = process;
  if (platform !== 'linux' && platform !== 'win32') {
    throw new Error(`package: no package for ${platform}`);
  }
  return platform;
}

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

/** Throws when the bundler took a module of a package that the notices do not cover. */
function checkBundle(root: string): void {
  const list = join(root, 'packages', 'app', 'out', 'bundled-modules.json');
  const shipped = shippedPackages(readFileSync(join(root, 'pnpm-lock.yaml'), 'utf8'));
  const problems = bundleProblems(
    JSON.parse(readFileSync(list, 'utf8')) as string[],
    new Set([...shipped.keys, ...shipped.helpers]),
    (folder) => {
      const file = join(folder, 'package.json');
      const { name, version } = JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>;
      return `${String(name)}@${String(version)}`;
    },
  );
  if (problems.length > 0) {
    throw new Error(`package: the bundle holds more than the notices do:\n${problems.join('\n')}`);
  }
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

/** The part of `app-builder-lib/out/toolsets/linux.js` that `useAppImageToolsOnly` calls. */
interface LinuxToolsets {
  getAppImageTools(version: string, arch: Arch): Promise<{ mksquashfs: string }>;
}

/**
 * Gives electron-builder its AppImage tools without the libraries that it copies into every AppImage.
 *
 * @remarks
 * They are old copies of `libindicator3` and `libappindicator3` (GPL-3), `libgconf-2`, `libnotify`,
 * `libXss` and `libXtst`. The application links none of them, shipped code may not be GPL (shared
 * decisions 2.10), and electron-builder has no setting against them. `release:check-fuses` fails for an
 * AppImage that holds one.
 *
 * @param version - The toolset that `electron-builder.json` pins.
 * @param into - An empty folder that lives as long as the build.
 */
async function useAppImageToolsOnly(version: string, into: string): Promise<void> {
  const toolsets = createRequire(createRequire(import.meta.url).resolve('electron-builder'))(
    'app-builder-lib/out/toolsets/linux',
  ) as LinuxToolsets;
  delete process.env['APPIMAGE_TOOLS_PATH'];
  // Downloads the tools and checks their SHA-256 value on first use.
  const tools = dirname((await toolsets.getAppImageTools(version, Arch.x64)).mksquashfs);
  for (const name of readdirSync(tools)) {
    if (name !== 'lib') symlinkSync(join(tools, name), join(into, name));
  }
  mkdirSync(join(into, 'lib', 'x64'), { recursive: true });
  process.env['APPIMAGE_TOOLS_PATH'] = into;
}

interface BuilderRun {
  readonly system: PackageSystem;
  readonly staging: string;
  readonly out: string;
  readonly installer: boolean;
  readonly portable: boolean;
  readonly fuses: FuseTable;
  /** The GDAL that goes beside the archive; a spike build has none. */
  readonly gdal?: string;
  /** Settings laid over the product settings. */
  readonly override?: Configuration;
}

/** Runs electron-builder on a staging folder and returns the unpacked folder. */
async function runBuilder(root: string, run: BuilderRun): Promise<string> {
  const { system } = run;
  const appDir = join(root, 'packages', 'app');
  // `icon.ico` for Windows and `icons/` for Linux, drawn by docs/design/logo/build.py. Without them
  // electron-builder only prints a line and takes Electron's own icon.
  const buildResources = join(appDir, 'build');
  for (const name of ['icon.ico', 'icons']) {
    if (!existsSync(join(buildResources, name)))
      throw new Error(`package: no ${name} in ${buildResources}`);
  }
  const own = electronRuntime(appDir);
  const cross = system !== process.platform;
  if (cross && system !== 'win32') throw new Error(`package: no package for ${system} from here`);
  const electron = cross ? await windowsRuntime(appDir, own.version) : own;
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
  const targets = [
    'dir',
    ...(run.installer ? INSTALLED[system] : []),
    ...(run.portable ? PORTABLE[system] : []),
  ];
  if (run.installer && process.platform === 'win32') {
    const nsis = product.toolsets?.nsis;
    if (typeof nsis !== 'string')
      throw new Error('package: electron-builder.json pins no NSIS version');
    await useNsisDirectly(nsis);
  }
  if (run.installer && cross) readUninstallerWithoutWine();
  if (run.portable && system === 'linux') {
    const appimage = product.toolsets?.appimage;
    if (typeof appimage !== 'string')
      throw new Error('package: electron-builder.json pins no AppImage tools');
    const tools = join(project, 'appimage-tools');
    mkdirSync(tools);
    await useAppImageToolsOnly(appimage, tools);
  }
  await build({
    projectDir: project,
    targets: (system === 'win32' ? Platform.WINDOWS : Platform.LINUX).createTarget(
      targets,
      Arch.x64,
    ),
    publish: 'never',
    config: {
      ...product,
      ...run.override,
      directories: { app: run.staging, output: run.out, buildResources },
      electronDist: electron.dist,
      electronVersion: electron.version,
      // Beside the program, where Electron's own notices are (STD-DEP-04).
      extraFiles: [{ from: join(root, NOTICES_PATH), to: NOTICES_NAME }],
      // The system cannot start a program from inside the archive.
      ...(run.gdal === undefined
        ? {}
        : {
            extraResources: [{ from: run.gdal, to: GDAL_FOLDER, filter: ['**/*', '!.complete'] }],
          }),
      afterExtract,
      afterPack,
    },
  });
  return join(run.out, UNPACKED[system]);
}

/** A temporary folder under its long name (Windows gives the short form). */
const temporaryFolder = (prefix: string): string =>
  realpathSync.native(mkdtempSync(join(tmpdir(), prefix)));

/** What to package. */
export interface PackageRequest {
  readonly flavours: readonly Flavour[];
  /** Also make the installer of the release flavour. */
  readonly installer: boolean;
  /** Also make its form that needs no installing: the AppImage, or the portable zip. */
  readonly portable: boolean;
  /** The system it is for; this one when left out. */
  readonly system?: PackageSystem;
}

/** Makes the Debian package of a release folder and reads it back; throws when it is wrong. */
async function packageDeb(
  folder: string,
  file: string,
  build: Omit<DebRequest, 'folder' | 'file'>,
): Promise<void> {
  writeDeb({ folder, file, ...build });
  const problems = [...debProblems(file), ...(await checkArtefact(file, 'release'))];
  if (problems.length > 0) {
    throw new Error(`package: the Debian package is wrong:\n${problems.join('\n')}`);
  }
}

/** Builds once and packages each flavour; throws when a result fails its check. */
export async function packageApplication(root: string, request: PackageRequest): Promise<void> {
  const appDir = join(root, 'packages', 'app');
  const system = request.system ?? ownSystem();
  step(runKernelsBuild(root, ['--check']));
  step(runDecodersBuild(root, ['--check']));
  // A list left by an earlier build must not stand for this one.
  rmSync(join(appDir, 'out', 'bundled-modules.json'), { force: true });
  buildApplication(root);
  checkBundle(root);
  const facts = readBuildFacts(root);
  const gdal = gdalSet(root, system);
  for (const flavour of request.flavours) {
    const temporary = temporaryFolder('miltiadis-stage-');
    try {
      const staging = join(temporary, 'app');
      stageApp(staging, {
        buildDir: join(appDir, 'out'),
        name: 'miltiadis',
        productName: 'Miltiadis',
        version: facts.appVersion,
        manifest: manifestText(facts, flavour),
        gdalList: gdalListText(gdal),
      });
      // Each system has its own folder, so a package for Windows leaves the Linux one where it is.
      const cross = system !== process.platform;
      const out = join(appDir, 'out', 'package', cross ? `${flavour}-${system}` : flavour);
      const installer = request.installer && flavour === 'release';
      const portable = request.portable && flavour === 'release';
      const folder = await runBuilder(root, {
        system,
        staging,
        out,
        installer,
        portable,
        fuses: fuseTable(flavour),
        gdal,
      });
      const problems = await checkArtefact(folder, flavour);
      if (problems.length > 0) {
        throw new Error(`package: the ${flavour} package is wrong:\n${problems.join('\n')}`);
      }
      console.log(`package: ${flavour}, commit ${facts.commit}: ${folder}`);
      if (installer && system === 'linux') {
        await packageDeb(folder, join(out, `miltiadis-amd64-${facts.appVersion}.deb`), {
          icons: join(appDir, 'build', 'icons'),
          appVersion: facts.appVersion,
          commit: facts.commit,
          commitSeconds: readCommitSeconds(root),
        });
      }
      if (installer) console.log(`package: installer in ${out}`);
      if (portable) console.log(`package: portable form in ${out}`);
    } finally {
      rmSync(temporary, { recursive: true, force: true });
    }
  }
}

/**
 * Packages the spike build of `packages/app/out/spike` into `into`, with the fuses of the release
 * flavour, and returns its executable.
 */
export async function packageSpikeBuild(root: string, into: string): Promise<string> {
  const appDir = join(root, 'packages', 'app');
  const staging = join(into, 'app');
  mkdirSync(into);
  stageApp(staging, {
    buildDir: join(appDir, 'out', 'spike'),
    name: 'miltiadis-spike',
    productName: 'MiltiadisSpike',
    version: packageVersion(appDir),
  });
  const system = ownSystem();
  const folder = await runBuilder(root, {
    system,
    staging,
    // Not `out`: electron-builder leaves out of the archive what lies where its output folder does,
    // relative to the project folder.
    out: join(into, 'dist'),
    installer: false,
    portable: false,
    fuses: fuseTable('release'),
    override: {
      appId: 'gr.miltiadis.spike',
      productName: 'MiltiadisSpike',
      linux: { executableName: 'miltiadis-spike' },
    },
  });
  return join(folder, system === 'win32' ? 'MiltiadisSpike.exe' : 'miltiadis-spike');
}
