/**
 * `pnpm tools release:check-fuses`: what a packaged application must be before it is run
 * (M0 plan 10.8, 11.2).
 *
 * @remarks
 * Owns: the check of one artefact against a flavour (the fuses read back from the executable, the
 * archive's content, the files beside it, the manifest and the kernel module it describes) and the
 * proof that the end-to-end package differs from the release package in one fuse only.
 * Does not own: the fuse values (`fuses.ts`), the archive's list (`archive.ts`) or starting the
 * application (`smoke.ts`).
 * Runs in: Node 24 and 26 only.
 */
import { createHash } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { BuildManifest } from '@miltiadis/domain';
import { archiveProblems, KERNELS_PATH, readArchive, type Archive } from './archive.ts';
import { openArtefact } from './artefact.ts';
import { fuseProblems, fuseTable, type Flavour } from './fuses.ts';

const archiveOf = (folder: string): Archive => readArchive(join(folder, 'resources', 'app.asar'));

/** The manifest inside the archive of an application folder; throws when it is missing or wrong. */
export function packagedManifest(folder: string): BuildManifest {
  const text = archiveOf(folder).read('build-manifest.json').toString('utf8');
  return BuildManifest.parse(JSON.parse(text));
}

/** What is wrong with the manifest of an archive that should be of `flavour`. */
function manifestProblems(archive: Archive, folder: string, flavour: Flavour): string[] {
  const manifest = packagedManifest(folder);
  const problems: string[] = [];
  if (manifest.flavour !== flavour) {
    problems.push(`build-manifest.json: flavour ${manifest.flavour}, not ${flavour}`);
  }
  const table: Readonly<Record<string, boolean>> = fuseTable(flavour);
  const listed = Object.keys(manifest.fuses);
  if (
    listed.length !== Object.keys(table).length ||
    listed.some((name) => manifest.fuses[name] !== table[name])
  ) {
    problems.push(`build-manifest.json: fuses differ from the ${flavour} table`);
  }
  const kernels = archive.read(KERNELS_PATH);
  const sha256 = createHash('sha256').update(kernels).digest('hex');
  if (sha256 !== manifest.kernels.sha256 || kernels.length !== manifest.kernels.bytes) {
    problems.push('kernels.wasm: not the module that build-manifest.json describes');
  }
  const packageJson = JSON.parse(archive.read('package.json').toString('utf8')) as object;
  if ('dependencies' in packageJson || 'devDependencies' in packageJson) {
    problems.push('package.json: lists dependencies');
  }
  return problems;
}

/** What is wrong with the artefact at `path` as a package of `flavour`; empty when nothing is. */
export async function checkArtefact(path: string, flavour: Flavour): Promise<string[]> {
  const artefact = openArtefact(path);
  try {
    const archive = archiveOf(artefact.folder);
    const problems = archiveProblems(archive.entries).map((p) => `app.asar: ${p}`);
    // Nothing beside the archive: no sample application, no unpacked files, no updater settings.
    for (const name of readdirSync(join(artefact.folder, 'resources'))) {
      if (name !== 'app.asar') problems.push(`resources/${name}: not part of a package`);
    }
    if (problems.length === 0) {
      problems.push(...manifestProblems(archive, artefact.folder, flavour));
    }
    problems.push(...(await fuseProblems(artefact.executable, fuseTable(flavour))));
    return problems;
  } finally {
    artefact.close();
  }
}

/** The manifest of a flavour without the two fields that the flavours may differ in. */
function common(folder: string): string {
  const fields = Object.entries(packagedManifest(folder));
  return JSON.stringify(fields.filter(([name]) => name !== 'flavour' && name !== 'fuses'));
}

/** Where the end-to-end package differs from the release package in more than its flavour. */
function differences(release: string, e2e: string): string[] {
  const a = openArtefact(release);
  const b = openArtefact(e2e);
  try {
    const first = archiveOf(a.folder);
    const second = archiveOf(b.folder);
    const paths = (archive: Archive): string[] => archive.entries.map((entry) => entry.path).sort();
    if (paths(first).join('\n') !== paths(second).join('\n')) {
      return ['the two archives do not hold the same files'];
    }
    const problems = paths(first)
      .filter((path) => path !== 'build-manifest.json')
      .filter((path) => !first.read(path).equals(second.read(path)))
      .map((path) => `${path}: differs between the release and the end-to-end package`);
    if (common(a.folder) !== common(b.folder)) {
      problems.push('build-manifest.json: differs in more than flavour and fuses');
    }
    return problems;
  } finally {
    a.close();
    b.close();
  }
}

/**
 * Runs the command.
 *
 * @param args - `<release artefact> [--e2e <end-to-end artefact>]`.
 * @returns Lines to print and the exit status.
 */
export async function runCheckFuses(
  args: readonly string[],
): Promise<{ output: string[]; status: number }> {
  const [release, flag, e2e] = args;
  const paired = args.length === 3 && flag === '--e2e' && e2e !== undefined;
  if (release === undefined || !(args.length === 1 || paired)) {
    throw new Error('release:check-fuses <release artefact> [--e2e <end-to-end artefact>]');
  }
  const problems = await checkArtefact(release, 'release');
  if (paired) {
    problems.push(...(await checkArtefact(e2e, 'e2e')).map((p) => `end-to-end: ${p}`));
    if (problems.length === 0) problems.push(...differences(release, e2e));
  }
  const output = problems.map((p) => `release:check-fuses: ${p}`);
  if (problems.length === 0) {
    output.push(
      `release:check-fuses: ok, the nine fuses of ${release} are the release table's` +
        (paired ? `; ${e2e} differs in EnableNodeCliInspectArguments only` : ''),
    );
  }
  return { output, status: problems.length === 0 ? 0 : 1 };
}
