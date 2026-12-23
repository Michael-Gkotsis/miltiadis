/**
 * What a Windows package needs when it is made on Linux (ADR-0043): Electron's Windows runtime, and
 * the uninstaller without Wine.
 *
 * @remarks
 * Owns: downloading and unpacking the runtime, and the change to electron-builder.
 * Does not own: the package (`package.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * The runtime comes through the `@electron/get` of the locked `electron` package and is held to the
 * SHA-256 list beside it, as `electron/install.js` does. The rest of a package is JavaScript and
 * `makensis`, which has a Linux build. Nothing checks here that the result starts on Windows.
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { crc32 } from 'node:zlib';

/** The parts of Electron's own dependencies that are called; neither is a dependency of ours. */
interface Downloader {
  readonly downloadArtifact: (request: {
    version: string;
    artifactName: string;
    platform: string;
    arch: string;
    checksums: Record<string, string>;
  }) => Promise<string>;
}
interface Extractor {
  readonly extract: (zip: string, options: { dir: string }) => Promise<unknown>;
}

/** The unpacked Windows runtime of Electron `version`, downloaded on first use. */
export async function windowsRuntime(
  appDir: string,
  version: string,
): Promise<{ dist: string; version: string }> {
  const dist = join(appDir, 'out', 'runtime', `electron-${version}-win32-x64`);
  if (!existsSync(join(dist, 'electron.exe'))) {
    const electron = realpathSync(join(appDir, 'node_modules', 'electron'));
    const from = createRequire(join(electron, 'install.js'));
    const { downloadArtifact } = from('@electron/get') as Downloader;
    const { extract } = from('@electron-internal/extract-zip') as Extractor;
    const zip = await downloadArtifact({
      version,
      artifactName: 'electron',
      platform: 'win32',
      arch: 'x64',
      checksums: JSON.parse(readFileSync(join(electron, 'checksums.json'), 'utf8')) as Record<
        string,
        string
      >,
    });
    // Unpacked beside its place first, so a run that is cut short leaves no half runtime there.
    const partial = `${dist}.partial`;
    rmSync(partial, { recursive: true, force: true });
    mkdirSync(partial, { recursive: true });
    await extract(zip, { dir: partial });
    rmSync(dist, { recursive: true, force: true });
    renameSync(partial, dist);
  }
  return { dist, version };
}

/** The parts of `app-builder-lib` that `readUninstallerWithoutWine` touches. */
interface WineVm {
  readonly WineVmManager: { prototype: { exec: (installer: string) => Promise<string> } };
}
interface NsisUtil {
  readonly UninstallerReader: {
    readonly exec: (installer: string, uninstaller: string) => Promise<void>;
  };
}

/**
 * An NSIS program with the checksum that its own integrity check expects: the CRC-32 of everything after
 * the first 512 bytes, in the last four.
 *
 * @remarks
 * `UninstallerReader` puts the installer's program in front of the uninstaller's data. The checksum in
 * that data was made for a program with the uninstaller's icon, so Windows would call the uninstaller
 * damaged and not run it.
 */
export function withNsisChecksum(program: Uint8Array): Uint8Array {
  const out = Buffer.from(program);
  out.writeUInt32LE(crc32(out.subarray(512, -4)), out.length - 4);
  return out;
}

/**
 * Makes electron-builder read the uninstaller out of its first installer, not run that installer.
 *
 * @remarks
 * NSIS writes an uninstaller only when an installer runs, so electron-builder runs a small one under
 * Wine and builds the real one with the result. On macOS it reads the uninstaller out of the file
 * instead; this takes the same function on Linux and corrects its checksum. The Wine that
 * electron-builder 26.18 offers for Linux has no Windows libraries and cannot start. Wine has no other
 * use in a build without an MSI.
 */
export function readUninstallerWithoutWine(): void {
  const from = createRequire(createRequire(import.meta.url).resolve('electron-builder'));
  const { WineVmManager } = from('app-builder-lib/out/vm/WineVm') as WineVm;
  const { UninstallerReader } = from('app-builder-lib/out/targets/nsis/nsisUtil') as NsisUtil;
  WineVmManager.prototype.exec = async (installer) => {
    // The name that `NsisTarget.js` gives it.
    const uninstaller = installer.replace(/exe$/, '__uninstaller.exe');
    await UninstallerReader.exec(installer, uninstaller);
    writeFileSync(uninstaller, withNsisChecksum(readFileSync(uninstaller)));
    return '';
  };
}
