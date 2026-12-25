/**
 * The staging folder that a package is made from: nothing but the application's own build.
 *
 * @remarks
 * Owns: assembling `out/main`, `out/preload`, `out/renderer` (with `kernels.wasm`), the manifest and a
 * `package.json` without dependencies into an empty folder.
 * Does not own: building those files (`electron-vite`, `pnpm kernels:build`) or packaging the folder
 * (`package.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * electron-builder is pointed here and never at `packages/app`: there it would pack every installed
 * package, although the build is bundled and needs none. `archive.ts` refuses an archive that holds
 * anything else.
 */
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GDAL_LIST } from './gdal-set.ts';

/** The parts of the electron-vite build, each with the file that shows it was built. */
const BUILT = { main: 'index.js', preload: 'index.cjs', renderer: 'index.html' } as const;

/** What a staging folder is made of. */
export interface StageInput {
  /** The electron-vite output folder: `packages/app/out`, or `out/spike` for a spike build. */
  readonly buildDir: string;
  /** The `name` and `productName` of the package; together they name the user-data folder. */
  readonly name: string;
  readonly productName: string;
  readonly version: string;
  /** The text of `build-manifest.json`; a spike build has none. */
  readonly manifest?: string;
  /** The text of `gdal-files.json`; a spike build has none. */
  readonly gdalList?: string;
}

/** Writes the staging folder into `folder`, which must not exist yet. */
export function stageApp(folder: string, input: StageInput): void {
  for (const [part, entry] of Object.entries(BUILT)) {
    if (!existsSync(join(input.buildDir, part, entry))) {
      throw new Error(`package: ${join(input.buildDir, part, entry)} is missing; build first`);
    }
  }
  mkdirSync(folder);
  for (const part of Object.keys(BUILT)) {
    cpSync(join(input.buildDir, part), join(folder, 'out', part), { recursive: true });
  }
  if (input.manifest !== undefined) {
    writeFileSync(join(folder, 'build-manifest.json'), input.manifest);
  }
  if (input.gdalList !== undefined) writeFileSync(join(folder, GDAL_LIST), input.gdalList);
  const packageJson = {
    name: input.name,
    productName: input.productName,
    version: input.version,
    description: 'Offline, map-based tactical planning, simulation and after-action review tool.',
    author: 'Miltiadis project',
    type: 'module',
    main: 'out/main/index.js',
    // Electron's application id on Linux; electron-builder names the desktop entry after it.
    desktopName: 'gr.miltiadis.app.desktop',
  };
  writeFileSync(join(folder, 'package.json'), `${JSON.stringify(packageJson, null, 2)}\n`);
}
