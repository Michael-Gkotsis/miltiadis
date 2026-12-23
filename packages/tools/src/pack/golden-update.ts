/**
 * `pnpm golden:update`: the fixture pack built again from its synthetic inputs, and its entries in
 * `tests/fixtures.lock.json` (M1 plan 10).
 *
 * @remarks
 * Owns: the committed fixture pack, its landmarks file and their lock entries. Nothing else writes them.
 * Does not own: the inputs (`synth-inputs.ts`) or the build (`pipeline.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * It needs a GDAL: `MILTIADIS_GDAL_BIN`, or the pinned one of `bash ci/gdal.sh install`. The committed
 * pack is made with the pinned one. The build report is not committed: it holds the timings of one
 * machine. A change of the fixture is a change of a golden, which is the owner's decision; the pull
 * request says why.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cpSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createProcessRunner } from './gdal/process-runner.ts';
import { parsePackBuildConfig } from './config.ts';
import { buildPack } from './pipeline.ts';
import { synthInputs } from './synth-inputs.ts';

/** Where the fixture packs lie, from the root of the repository. */
export const FIXTURE_PACKS = 'packages/app/e2e/fixtures/packs';

/** The fixture pack. */
export const FIXTURE_PACK = `${FIXTURE_PACKS}/fixture-tiny.tpack`;

/** The places of the fixture pack whose position is known by construction. */
export const FIXTURE_LANDMARKS = `${FIXTURE_PACKS}/fixture-tiny.landmarks.json`;

/** The seed of the fixture. */
export const FIXTURE_SEED = 1;

const LOCK = 'tests/fixtures.lock.json';

/** The bin folder of the GDAL to build with: a named one, or else the pinned one when installed. */
export function gdalBin(root: string): string | undefined {
  const named = process.env['MILTIADIS_GDAL_BIN'];
  if (named !== undefined) return named;
  const pinned = spawnSync('bash', [join(root, 'ci/gdal.sh'), 'bin'], { encoding: 'utf8' });
  return pinned.status === 0 ? pinned.stdout.trim() : undefined;
}

/** Builds the fixture pack from its inputs into `outDir`, without the build report. */
export async function buildFixture(binDir: string, folder: string, outDir: string): Promise<void> {
  const file = synthInputs(FIXTURE_SEED, join(folder, 'inputs'));
  const config = parsePackBuildConfig(readFileSync(file, 'utf8'), join(folder, 'inputs'));
  if (!config.ok) throw config.error;
  const sourceDateEpoch = Date.parse(`${config.value.builtOn}T00:00:00Z`) / 1000;
  const runner = createProcessRunner({ binDir, env: process.env, sourceDateEpoch });
  const built = await buildPack(config.value, { runner, workDir: join(folder, 'work'), outDir });
  if (!built.ok) throw built.error;
  rmSync(join(outDir, 'build-report.json'));
}

/** The files below `folder`, as forward-slash paths relative to it, sorted. */
export function filesBelow(folder: string): string[] {
  return readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((name) => statSync(join(folder, name)).isFile())
    .map((name) => name.replaceAll('\\', '/'))
    .sort();
}

/** Writes the lock entries of every file of the fixture, in the place of the old ones. */
function lock(root: string): number {
  // SAFETY: a committed file of this repository, in this shape.
  const held = JSON.parse(readFileSync(join(root, LOCK), 'utf8')) as {
    fixtures: { path: string }[];
  };
  const files = [
    FIXTURE_LANDMARKS,
    ...filesBelow(join(root, FIXTURE_PACK)).map((name) => `${FIXTURE_PACK}/${name}`),
  ];
  const entries = files.map((path) => {
    const content = readFileSync(join(root, path));
    return {
      path,
      bytes: content.length,
      sha256: createHash('sha256').update(content).digest('hex'),
      url: null,
      licence: 'made in this repository',
      tier: 'local',
    };
  });
  const others = held.fixtures.filter(({ path }) => !path.startsWith(`${FIXTURE_PACKS}/`));
  const fixtures = [...others, ...entries].sort((a, b) => (a.path < b.path ? -1 : 1));
  // The lock keeps the order of its own keys.
  writeFileSync(join(root, LOCK), `${JSON.stringify({ ...held, fixtures }, null, 2)}\n`);
  return entries.length;
}

/** Runs `pnpm golden:update`. */
export async function runGoldenUpdate(
  root: string,
): Promise<{ output: readonly string[]; status: number }> {
  const binDir = gdalBin(root);
  if (binDir === undefined) {
    return { output: ['golden:update: no GDAL: run `bash ci/gdal.sh install`'], status: 1 };
  }
  const folder = mkdtempSync(join(tmpdir(), 'golden-pack-'));
  try {
    const made = join(folder, 'pack');
    await buildFixture(binDir, folder, made);
    rmSync(join(root, FIXTURE_PACK), { recursive: true, force: true });
    cpSync(made, join(root, FIXTURE_PACK), { recursive: true });
    const marks = readFileSync(join(folder, 'inputs/landmarks.json'), 'utf8');
    writeFileSync(join(root, FIXTURE_LANDMARKS), marks);
    const count = lock(root);
    const manifest = JSON.parse(readFileSync(join(made, 'manifest.json'), 'utf8')) as {
      contentHash: string;
    };
    return {
      output: [
        `golden:update: ${FIXTURE_PACK}, ${String(count)} files locked, content hash ${manifest.contentHash}`,
      ],
      status: 0,
    };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
