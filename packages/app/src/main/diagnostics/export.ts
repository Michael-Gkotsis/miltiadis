/**
 * The export bundle: a zip that the person can open and read before it leaves the machine (M0 plan
 * 3.5; STD-LOG-02).
 *
 * @remarks
 * Owns: what the bundle holds, its `README.txt`, and writing it where the person chose.
 * Does not own: the save dialog (the composition root passes it), the log (`log.ts`) or the zip bytes
 * (`zip-store.ts`).
 * Runs in: Electron main.
 *
 * `README.txt` is English, like the log it comes with (STD-LOG-01): main has no message catalogue.
 *
 * SECURITY: the file names are fixed here and the person picks the target in a dialog of main; no
 * path comes from the renderer. Nothing is sent anywhere.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { logFiles } from './log.ts';
import { zipStore, type ZipEntry } from './zip-store.ts';

/** What the export needs. */
export interface ExportDeps {
  /** `<userData>/diagnostics`. */
  readonly logFolder: string;
  /** `<userData>/hardware-profile.json`; there is none before a hardware probe. */
  readonly profileFile: string;
  /** `build-manifest.json` of the package; a development build has none. */
  readonly manifestFile: string;
  /** Asks the person where to save; `null` when they cancel. */
  readonly chooseTarget: (suggestedName: string) => Promise<string | null>;
  readonly now: () => number;
}

/** The answer of `diagnostics:export`. */
export interface ExportResult {
  readonly saved: boolean;
  readonly bytes: number;
}

/** What `README.txt` says of each entry. */
const ABOUT = {
  'README.txt': 'this list',
  'build-manifest.json': 'the versions and checksums of this build',
  'hardware-profile.json': 'what the hardware probe measured on this computer',
  log: "the application's log, one record on each line; the highest number is the newest",
} as const;

function readme(names: readonly string[]): string {
  const about = (name: string): string =>
    name in ABOUT ? ABOUT[name as keyof typeof ABOUT] : ABOUT.log;
  return [
    'Miltiadis diagnostics',
    '',
    'This file was made on this computer because someone asked to export the diagnostics. Nothing was',
    "sent anywhere. It holds the application's own log and facts about the build and the hardware:",
    'times, counts, sizes, codes and hardware names. It holds no scenario content. Open the files and',
    'read them before you pass this one on.',
    '',
    'Files:',
    ...names.map((name) => `- ${name}: ${about(name)}`),
    '',
  ].join('\n');
}

/** The entry for `path`, or none when there is no such file to read. */
async function entry(name: string, path: string): Promise<ZipEntry[]> {
  try {
    return [{ name, data: await readFile(path) }];
  } catch {
    // Left out of the bundle and of its list: what can be read is still worth having.
    return [];
  }
}

/**
 * Asks where to save, then writes the bundle there.
 *
 * @throws The file system's error when the target cannot be written.
 */
export async function exportDiagnostics(deps: ExportDeps): Promise<ExportResult> {
  const day = new Date(deps.now()).toISOString().slice(0, 10);
  const target = await deps.chooseTarget(`miltiadis-diagnostics-${day}.zip`);
  if (target === null) return { saved: false, bytes: 0 };
  const files = (
    await Promise.all([
      entry('build-manifest.json', deps.manifestFile),
      entry('hardware-profile.json', deps.profileFile),
      ...logFiles(deps.logFolder).map(({ name }) =>
        entry(`diagnostics/${name}`, join(deps.logFolder, name)),
      ),
    ])
  ).flat();
  const names = ['README.txt', ...files.map((file) => file.name)];
  const zip = zipStore(
    [{ name: 'README.txt', data: Buffer.from(readme(names)) }, ...files],
    deps.now(),
  );
  await writeFile(target, zip);
  return { saved: true, bytes: zip.length };
}
