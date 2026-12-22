/**
 * `pnpm tools app:unpacked`: the application as a runnable folder, until the installer (M00-T17).
 *
 * @remarks
 * Owns: assembling the electron-vite build and the Electron runtime into `miltiadis-<system>-x64/`:
 * the Electron files, the executable renamed to `miltiadis`, and `resources/app/` with `package.json`
 * and `out/main`, `out/preload`, `out/renderer`. This is the folder that CI's `build (linux)` job archives and uploads
 * on every run (owner rule of 11 Dec 2026).
 * Does not own: the electron-vite build (`pnpm build`), packaging, fuses, the build manifest or the
 * installer (electron-builder, M00-T17, which replaces this).
 * Runs in: Node 24 and 26 only.
 *
 * The folder is not packed into an ASAR archive and has no fuses set, so it is a development artefact
 * and not the release flavour. Electron finds `resources/app` beside its executable.
 */
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';

/** The parts of the electron-vite build, each with the file that shows it was built. */
const BUILT = { main: 'index.js', preload: 'index.cjs', renderer: 'index.html' } as const;

/** The result of assembling. */
export interface UnpackedResult {
  /** The folder that was written. */
  readonly folder: string;
  /** The executable inside it. */
  readonly executable: string;
}

/** Assembles the folder under `outDir`; `root` is the repository root. */
export function assembleUnpacked(root: string, outDir: string): UnpackedResult {
  const appDir = join(root, 'packages', 'app');
  for (const [part, entry] of Object.entries(BUILT)) {
    if (!existsSync(join(appDir, 'out', part, entry))) {
      throw new Error(
        `app:unpacked: packages/app/out/${part} is missing; run \`pnpm build\` first`,
      );
    }
  }
  const electronDir = join(appDir, 'node_modules', 'electron');
  const pathFile = join(electronDir, 'path.txt');
  if (!existsSync(pathFile)) {
    throw new Error(
      'app:unpacked: the Electron runtime is not downloaded; run `node packages/app/node_modules/electron/install.js`',
    );
  }
  const windows = process.platform === 'win32';
  const system = windows ? 'win32' : 'linux';
  const folder = resolve(outDir, `miltiadis-${system}-x64`);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  cpSync(join(electronDir, 'dist'), folder, { recursive: true });

  const original = readFileSync(pathFile, 'utf8'); // `electron` or `electron.exe`
  const executable = windows ? 'miltiadis.exe' : 'miltiadis';
  renameSync(join(folder, original), join(folder, executable));

  const pkg = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')) as { version: string };
  const app = join(folder, 'resources', 'app');
  mkdirSync(app, { recursive: true });
  writeFileSync(
    join(app, 'package.json'),
    `${JSON.stringify({ name: 'miltiadis', productName: 'Miltiadis', version: pkg.version, type: 'module', main: 'out/main/index.js' }, null, 2)}\n`,
  );
  for (const part of Object.keys(BUILT)) {
    cpSync(join(appDir, 'out', part), join(app, 'out', part), { recursive: true });
  }
  return { folder, executable: join(folder, executable) };
}
