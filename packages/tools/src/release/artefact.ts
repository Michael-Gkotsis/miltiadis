/**
 * A packaged artefact as the release checks see it: a folder with its executable and resources.
 *
 * @remarks
 * Owns: telling an unpacked folder from an AppImage, unpacking an AppImage into a temporary folder,
 * and finding the executable.
 * Does not own: what is checked (`check-fuses.ts`, `smoke.ts`).
 * Runs in: Node 24 and 26 only. An AppImage is unpacked by running its own runtime, on Linux.
 *
 * Only the two executable names of the application are accepted (`miltiadis`, `Miltiadis.exe`), so a
 * packaged spike build is not an artefact. An NSIS installer is not unpacked: check the
 * `win-unpacked` folder that it was made from.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

/** An opened artefact. */
export interface Artefact {
  /** The application folder: the unpacked folder, or the unpacked AppImage. */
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
  if (!file.endsWith('.AppImage')) {
    throw new Error(`release: ${file} is neither a folder nor an AppImage`);
  }
  const temporary = mkdtempSync(join(tmpdir(), 'miltiadis-appimage-'));
  const close = (): void => {
    rmSync(temporary, { recursive: true, force: true });
  };
  const unpacked = spawnSync(file, ['--appimage-extract'], {
    cwd: temporary,
    stdio: 'ignore',
    timeout: 120_000,
  });
  if (unpacked.status !== 0) {
    close();
    throw new Error(`release: ${file} could not be unpacked`);
  }
  const folder = join(temporary, 'squashfs-root');
  return { folder, ...executableIn(folder), appImage: file, close };
}
