/**
 * Spike S-13: the code cache of `app://` (M0 plan 10.4; PERF-BLD-02). `pnpm spike S-13`.
 *
 * @remarks
 * Owns: the rounds of starts of the release folder of `pnpm package` (per round one new profile,
 * three starts with it and one more with the folder `Code Cache` removed), the medians, the size of
 * the code cache and the S-13 record. Pass: the third start is not slower than the first. The plan's
 * fallback for a slower one is that no gain is recorded and the flags stay, so it is not a failure;
 * a start that fails and a code cache that holds no code are.
 * Does not own: a start (`../release/smoke.ts`), the flags that make the cache (`app`) or the report
 * file (`electron-spike.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * The first start also makes the profile and the catalogue, so it is slower for more than the cache.
 * The start with the cache removed, on the same profile, shows what the cache alone does. Several
 * rounds and their medians, because one start on a shared machine says little. The system's file
 * cache is not emptied. The times are those of the `READY` line.
 */
import { existsSync, mkdtempSync, readdirSync, realpathSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { median } from '../bench/stats.ts';
import { openArtefact, type Artefact } from '../release/artefact.ts';
import { packagedManifest } from '../release/check-fuses.ts';
import { startOnce } from '../release/smoke.ts';
import type { SpikeRecord } from './s08.ts';

const ROUNDS = 5;
/** How long a start runs on after `READY`, so that the cache is written before the quit. */
const SETTLE_MS = 1000;
/**
 * A used code cache holds more than this: the application's scripts give over 1 MB, and the index
 * and block files that an unused one has stay well below it.
 */
const LEAST_CODE_BYTES = 64 * 1024;

/** One round: the four starts of one profile and the code cache after the third. */
export interface S13Round {
  readonly firstMs: number;
  readonly secondMs: number;
  readonly thirdMs: number;
  readonly withoutCacheMs: number;
  /** Files and bytes of the whole folder `Code Cache`. */
  readonly cacheFiles: number;
  readonly cacheBytes: number;
  /** Bytes of compiled scripts: the folder `Code Cache/js` without its indexes. */
  readonly cachedCodeBytes: number;
}

/** The files below `folder`, each with its path from there and its size; none without a folder. */
function filesBelow(folder: string): { readonly path: string; readonly bytes: number }[] {
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => {
      const path = join(entry.parentPath, entry.name);
      return { path: relative(folder, path), bytes: statSync(path).size };
    });
}

/** What the code cache of a profile holds. */
function cacheOf(
  userData: string,
): Pick<S13Round, 'cacheFiles' | 'cacheBytes' | 'cachedCodeBytes'> {
  const files = filesBelow(join(userData, 'Code Cache'));
  const total = (list: typeof files): number => list.reduce((sum, file) => sum + file.bytes, 0);
  const code = files.filter(({ path }) => {
    const parts = path.split(sep);
    return parts[0] === 'js' && !parts.some((part) => part.includes('index'));
  });
  return { cacheFiles: files.length, cacheBytes: total(files), cachedCodeBytes: total(code) };
}

/** Starts the artefact once with the profile in `temporary`; throws unless the start was clean. */
async function start(
  artefact: Artefact,
  temporary: string,
): Promise<{ ms: number; userData: string }> {
  const run = await startOnce(artefact, temporary, { settleMs: SETTLE_MS });
  if (run.problems.length > 0 || run.readyMs === undefined) {
    throw new Error(`a start failed: ${run.problems.join('; ')}`);
  }
  return { ms: Number(run.readyMs), userData: run.userData };
}

/** The four starts of one new profile. */
async function runRound(artefact: Artefact): Promise<S13Round> {
  const temporary = realpathSync.native(mkdtempSync(join(tmpdir(), 'miltiadis-s13-')));
  try {
    const first = await start(artefact, temporary);
    const second = await start(artefact, temporary);
    const third = await start(artefact, temporary);
    const cache = cacheOf(third.userData);
    rmSync(join(third.userData, 'Code Cache'), {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 200,
    });
    const without = await start(artefact, temporary);
    return {
      firstMs: first.ms,
      secondMs: second.ms,
      thirdMs: third.ms,
      withoutCacheMs: without.ms,
      ...cache,
    };
  } finally {
    rmSync(temporary, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}

/**
 * The record of the spike.
 *
 * @param rounds - The rounds that ran to their end.
 * @param failure - Why a start failed, or `null`.
 */
export function s13Record(rounds: readonly S13Round[], failure: string | null): SpikeRecord {
  const of = (name: keyof S13Round): number => median(rounds.map((round) => round[name]));
  const problem =
    failure ??
    (rounds.every((round) => round.cachedCodeBytes > LEAST_CODE_BYTES)
      ? null
      : 'the code cache holds no compiled script');
  const slower = of('thirdMs') > of('firstMs');
  return {
    id: 'S-13',
    title:
      'Code cache for app://: three starts with one profile, the third not slower than the first',
    outcome: problem !== null ? 'fail' : slower ? 'fallback-taken' : 'pass',
    measured:
      rounds.length === 0
        ? { rounds: 0 }
        : {
            rounds: rounds.length,
            firstStartMs: of('firstMs'),
            secondStartMs: of('secondMs'),
            thirdStartMs: of('thirdMs'),
            withoutCodeCacheMs: of('withoutCacheMs'),
            codeCacheFiles: of('cacheFiles'),
            codeCacheBytes: of('cacheBytes'),
          },
    note:
      problem?.slice(0, 400) ??
      (slower
        ? 'The third start was slower than the first: no gain is recorded and the flags stay.'
        : 'Medians of READY. The first start also makes the profile; the start with the code cache removed shows what the cache alone does.'),
  };
}

/** Runs S-13 on the release folder that `pnpm package` made under `root`. */
export async function runS13(root: string): Promise<SpikeRecord> {
  const unpacked = process.platform === 'win32' ? 'win-unpacked' : 'linux-unpacked';
  const artefact = openArtefact(join(root, 'packages/app/out/package/release', unpacked));
  const rounds: S13Round[] = [];
  let failure: string | null = null;
  try {
    while (rounds.length < ROUNDS) rounds.push(await runRound(artefact));
  } catch (error) {
    failure = error instanceof Error ? error.message : String(error);
  }
  const record = s13Record(rounds, failure);
  return {
    ...record,
    measured: {
      ...record.measured,
      appCommit: packagedManifest(artefact.folder).commit,
      system: process.platform,
    },
  };
}
