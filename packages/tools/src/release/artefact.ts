/**
 * A packaged artefact as the release checks see it: a folder with its executable and resources.
 *
 * @remarks
 * Owns: telling an unpacked folder from an AppImage and a Debian package, unpacking those two into a
 * temporary folder, and finding the executable.
 * Does not own: what is checked (`check-fuses.ts`, `smoke.ts`).
 * Runs in: Node 24 and 26 only. On Linux an AppImage is unpacked by running its own runtime, and a
 * Debian package by `dpkg-deb`; neither is installed.
 *
 * Only the two executable names of the application are accepted (`miltiadis`, `Miltiadis.exe`), so a
 * packaged spike build is not an artefact. An NSIS installer is not unpacked: check the
 * `win-unpacked` folder that it was made from.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { DEB_APP_DIR } from './deb.ts';

/** An opened artefact. */
export interface Artefact {
  /** The application folder: the unpacked folder, or the one inside the AppImage or package. */
  readonly folder: string;
  readonly executable: string;
  readonly system: 'linux' | 'win32';
  /** The AppImage file, when the artefact is one. */
  readonly appImage?: string;
  /** Removes what opening wrote. */
  readonly close: () => void;
}

/** The application's executable in `folder`. */
function executableIn(folder: string): { executable: string; system: 'linux' | 'win32' } {
  for (const [name, system] of [
    ['Miltiadis.exe', 'win32'],
    ['miltiadis', 'linux'],
  ] as const) {
    const executable = join(folder, name);
    if (existsSync(executable)) return { executable, system };
  }
  throw new Error(`release: ${folder} holds no Miltiadis executable`);
}

/** Opens the artefact at `path`. */
export function openArtefact(path: string): Artefact {
  const file = resolve(path);
  if (statSync(file).isDirectory()) {
    return { folder: file, ...executableIn(file), close: () => undefined };
  }
  const isDeb = file.endsWith('.deb');
  if (!isDeb && !file.endsWith('.AppImage')) {
    throw new Error(`release: ${file} is neither a folder, an AppImage nor a Debian package`);
  }
  const temporary = mkdtempSync(join(tmpdir(), 'miltiadis-artefact-'));
  const close = (): void => {
    rmSync(temporary, { recursive: true, force: true });
  };
  const [command, args] = isDeb
    ? ['dpkg-deb', ['--extract', file, 'deb-root']]
    : [file, ['--appimage-extract']];
  const unpacked = spawnSync(command, args, {
    cwd: temporary,
    stdio: 'ignore',
    timeout: 120_000,
  });
  if (unpacked.status !== 0) {
    close();
    throw new Error(`release: ${file} could not be unpacked`);
  }
  if (isDeb) {
    const folder = join(temporary, 'deb-root', DEB_APP_DIR);
    return { folder, ...executableIn(folder), close };
  }
  const folder = join(temporary, 'squashfs-root');
  return { folder, ...executableIn(folder), appImage: file, close };
}
