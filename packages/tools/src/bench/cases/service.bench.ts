/**
 * The terrain service with its pool of worker threads (M2 plan 5.1, 5.5): how long a viewshed takes from
 * the question to its last part, how soon a new place has its quick answer, how long a pack takes to
 * open, and what opening, repeating and sharing out cost in tiles and kernel calls.
 *
 * @remarks
 * Owns: the questions, their times, and the synthetic grid that they are asked on, which is made
 * once and kept under `node_modules/.cache/`.
 * Does not own: the service (`@miltiadis/terrain`), its threads (`../../terrain/thread-pool.ts`) or the
 * heights (`../../pack/grid/synth-ground.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * The counters are taken on the fixture pack. The times need cells of 1 m over 10 km, which no pack of
 * the repository has. The application runs the same service and kernels; what drawing adds is
 * measured there (`m2-app.bench.ts`).
 */
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PackDescriptor, TerrainService, ViewshedRequest } from '@miltiadis/terrain';
import { MEMORY_CLASSES } from '@miltiadis/terrain/kernels';
import { synthFrame, synthGrid } from '../../pack/grid/synth-ground.ts';
import { descriptorIn, openTerrain } from '../../terrain/thread-pool.ts';
import type { MeasuredCase, Measurement } from '../registry.ts';
import { statOf } from '../stats.ts';

const FIXTURE = fileURLToPath(
  new URL('../../../../app/e2e/fixtures/packs/fixture-tiny.tpack', import.meta.url),
);
const SEED = 7;
const CELLS = 10_240;

/** Places that are asked for; the first ones only warm the tiles and the compiler up. */
const PLACES = { warm: 5, timed: 30 };
/** The widest radius takes seconds, so it is asked for less often. */
const WIDE_PLACES = { warm: 1, timed: 5 };
const TS_PLACES = { warm: 2, timed: 3 };
const OPENINGS = 5;
/** Between two places: more than a cell of the quick answer, which has 8 m. */
const APART_M = 9;

type Counters = ReturnType<TerrainService['counters']>;

/** What `work` adds to the counters. */
async function counting(service: TerrainService, work: () => Promise<unknown>): Promise<Counters> {
  const before = service.counters();
  await work();
  const after = Object.entries(service.counters());
  // SAFETY: the names stay as they are.
  return Object.fromEntries(
    after.map(([name, value]) => [name, value - before[name as keyof Counters]]),
  ) as Counters;
}

const viewFrom = (east: number, north: number, radiusM: number): ViewshedRequest => ({
  observer: { xMm: Math.round(east * 1000) + 500, yMm: Math.round(north * 1000) + 500 },
  ...{ observerHeightMm: 2000, targetHeightMm: 1500, radiusMm: radiusM * 1000 },
  ...{ blockMode: 'surface', isCurved: true },
});

/** Asks, lets go of every part at once, and answers the time to the last one. */
async function ask(service: TerrainService, request: ViewshedRequest) {
  const startMs = performance.now();
  const parts: string[] = [];
  const run = service.viewshed(request, (layer) => {
    parts.push(`${layer.key}:${JSON.stringify(layer.counts)}`);
    layer.release();
  });
  const done = await run.done;
  if (!done.ok) throw new Error(`bench: ${done.error.code}`);
  return { lastMs: performance.now() - startMs, parts };
}

const count = (budgetId: string, value: number, unit: string): Measurement => ({
  ...{ budgetId, value, unit, samples: 1, checksum: null },
  counters: { [unit]: value },
});

const TILES_OPENED = 'terrain.pack.open.tiles-decoded';
const REPEAT_CALLS = 'terrain.viewshed.repeat.kernel-calls';
const REPEAT_TILES = 'terrain.viewshed.repeat.tiles-decoded';
const SPLITS = 'terrain.viewshed.workers.counter-sets';
/** What depends on which worker took which chunk and is no work of the kernels. */
const BY_CHANCE: readonly string[] = ['cursorTileSwitches'];

const counters: MeasuredCase = {
  kind: 'measured',
  id: 'terrain.service.counters',
  budgetIds: [TILES_OPENED, REPEAT_CALLS, REPEAT_TILES, SPLITS],
  runtime: 'node',
  kernelSet: 'wasm',
  processes: 1,
  async measure({ note }) {
    const request = viewFrom(2000, 2000, 800);
    const pack = descriptorIn(FIXTURE);
    const sets = new Set<string>();
    let opened: Counters | undefined;
    let repeated: Counters | undefined;
    for (const threads of [1, 2, 3]) {
      const service = await openTerrain(FIXTURE, { threads, kernels: 'wasm' }, pack);
      try {
        // Opened again, because the first time also has the self-test of each worker.
        opened = await counting(service, () => service.openPack(pack));
        let parts: readonly string[] = [];
        const asked = await counting(service, async () => {
          ({ parts } = await ask(service, request));
        });
        const work = Object.entries(asked).filter(
          ([name, value]) => value > 0 && !BY_CHANCE.includes(name),
        );
        note(`${String(threads)} threads: ${JSON.stringify(Object.fromEntries(work))}`);
        sets.add(JSON.stringify([parts, work]));
        repeated = await counting(service, () => ask(service, request));
      } finally {
        await service.dispose();
      }
    }
    return [
      count(TILES_OPENED, opened?.tilesDecoded ?? Number.NaN, 'tiles'),
      count(REPEAT_CALLS, repeated?.kernelCalls ?? Number.NaN, 'calls'),
      count(REPEAT_TILES, repeated?.tilesDecoded ?? Number.NaN, 'tiles'),
      count(SPLITS, sets.size, 'sets'),
    ];
  },
};

export const serviceCounterCases = [counters];

/** The synthetic grid, made on the first run on a machine. */
async function synthetic(root: string): Promise<{ folder: string; pack: PackDescriptor }> {
  const name = `synth-${String(SEED)}-${String(CELLS)}`;
  const folder = join(root, 'node_modules/.cache/miltiadis-bench', name);
  const described = join(folder, 'pack.json');
  if (!existsSync(described)) {
    // Made beside its place, so that a run that was stopped leaves nothing that looks whole.
    const making = `${folder}.making`;
    rmSync(making, { recursive: true, force: true });
    mkdirSync(making, { recursive: true });
    const layers = await synthGrid(SEED, CELLS, making);
    const pack: PackDescriptor = {
      frame: synthFrame(CELLS),
      files: ['elevation', 'surface', 'canopy'].map((key, i) => ({
        file: `${key}.tgs`,
        bytes: layers[i]?.bytes ?? 0,
        nativeLevel: 0,
      })),
      errorsMm: [100],
    };
    writeFileSync(join(making, 'pack.json'), JSON.stringify(pack));
    renameSync(making, folder);
  }
  // SAFETY: written above, in this shape.
  return { folder, pack: JSON.parse(readFileSync(described, 'utf8')) as PackDescriptor };
}

/** The workers that the application starts on a machine like this one (`terrain-host.ts`). */
const threadsHere = (): number => Math.min(4, Math.max(1, Math.floor(availableParallelism() / 4)));

const COARSE = 'terrain.pack.coarse-tier';
const FIRST = 'terrain.viewshed.first-preview';
const RADII = {
  'terrain.viewshed.r2-800m': 800,
  'terrain.viewshed.r2-2km': 2000,
  'terrain.viewshed.r2-5km-bands': 5000,
} as const;

export const serviceTimedCase: MeasuredCase = {
  kind: 'measured',
  id: 'terrain.service',
  budgetIds: [COARSE, ...Object.keys(RADII), FIRST],
  runtime: 'node',
  kernelSet: 'wasm',
  processes: 1,
  async measure({ root, note }) {
    const { folder, pack } = await synthetic(root);
    // The memory of the smallest machine that the budgets are for (8 GB).
    const sizes = MEMORY_CLASSES.target;
    const options = { threads: threadsHere(), kernels: 'wasm', sizes } as const;
    const rows: Measurement[] = [];
    const row = (budgetId: string, stat: 'p50' | 'p95', times: readonly number[]): void => {
      const p50Ms = Math.round(statOf(times, 'p50'));
      const value = statOf(times, stat);
      note(`${budgetId}: ${stat} ${value.toFixed(1)} ms, p50 ${String(p50Ms)} ms`);
      const facts = {
        samples: times.length,
        checksum: null,
        counters: { p50Ms, threads: options.threads },
      };
      rows.push({ budgetId, value, unit: 'ms', ...facts });
    };

    const openings: number[] = [];
    for (let i = 0; i < OPENINGS; i += 1) {
      const service = await openTerrain(folder, options, pack);
      const startMs = performance.now();
      const again = await service.openPack(pack);
      if (!again.ok) throw new Error(`bench: ${again.error.code}`);
      openings.push(performance.now() - startMs);
      await service.dispose();
    }
    row(COARSE, 'p50', openings);

    const service = await openTerrain(folder, options, pack);
    // The same questions to the TypeScript kernels, which take over where WebAssembly fails; no limit.
    const plain = await openTerrain(folder, { ...options, kernels: 'ts' }, pack);
    try {
      // Every place is in a cell of its own, also in the quick answer, so that nothing is kept from before.
      let step = 0;
      const timesOf = async (
        asked: TerrainService,
        { warm, timed }: typeof PLACES,
        request: (from: (radiusM: number) => ViewshedRequest) => ViewshedRequest,
      ): Promise<number[]> => {
        const times: number[] = [];
        for (let i = 0; i < warm + timed; i += 1) {
          step += 1;
          const from = (radiusM: number): ViewshedRequest =>
            viewFrom(
              CELLS / 2 + APART_M * (step % 32),
              CELLS / 2 + APART_M * Math.floor(step / 32),
              radiusM,
            );
          const { lastMs } = await ask(asked, request(from));
          if (i >= warm) times.push(lastMs);
        }
        return times;
      };
      const both = async (
        budgetId: string,
        places: typeof PLACES,
        request: Parameters<typeof timesOf>[2],
      ): Promise<void> => {
        row(budgetId, places === PLACES ? 'p95' : 'p50', await timesOf(service, places, request));
        const inTs = statOf(await timesOf(plain, TS_PLACES, request), 'p50');
        note(`${budgetId}: TypeScript kernels p50 ${inTs.toFixed(1)} ms`);
      };
      for (const [budgetId, radiusM] of Object.entries(RADII)) {
        await both(budgetId, radiusM > 2000 ? WIDE_PLACES : PLACES, (from) => from(radiusM));
      }
      await both(FIRST, PLACES, (from) => ({ ...from(2000), isPreviewOnly: true }));
    } finally {
      await service.dispose();
      await plain.dispose();
    }
    return rows;
  },
};
