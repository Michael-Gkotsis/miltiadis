/**
 * `terrain:los`, `terrain:profile` and `terrain:viewshed`: the answers of the terrain service without the
 * application (M2 plan 7.5).
 *
 * @remarks
 * Owns: reading the arguments, and printing the answers with a digest that is the same for the same pack
 * and request on every machine.
 * Does not own: the answers (`@miltiadis/terrain`).
 * Runs in: Node 24 and 26 only.
 */
import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';
import type { BlockMode, GridPoint, TerrainService } from '@miltiadis/terrain';
import { u32At } from '@miltiadis/terrain/kernels';
import { openTerrain } from './thread-pool.ts';

const OPTIONS = {
  a: { type: 'string' },
  b: { type: 'string' },
  at: { type: 'string' },
  observer: { type: 'string', default: '2' },
  target: { type: 'string', default: '1' },
  radius: { type: 'string', default: '800' },
  blocks: { type: 'string', default: 'surface' },
  kernels: { type: 'string', default: 'wasm' },
  threads: { type: 'string', default: '4' },
  flat: { type: 'boolean', default: false },
  exact: { type: 'boolean', default: false },
} as const;

/** The arguments that the three commands share, for their help. */
export const TERRAIN_HELP =
  '<pack> [--observer 2] [--target 1] [--blocks bare|surface|structures] [--flat] [--kernels wasm|ts] [--threads 4]; places are metres east,north of the south-west corner';

const MODES: readonly string[] = ['bare', 'surface', 'structures'] satisfies BlockMode[];

const mmOf = (metres: string): number => {
  const mm = Math.round(Number(metres) * 1000);
  if (metres === '' || !Number.isSafeInteger(mm))
    throw new Error(`not a number of metres: ${metres}`);
  return mm;
};
const placeOf = (text: string | undefined, name: string): GridPoint => {
  const [x, y, more] = (text ?? '').split(',');
  if (x === undefined || y === undefined || more !== undefined) {
    throw new Error(`--${name} needs metres east,north`);
  }
  return { xMm: mmOf(x), yMm: mmOf(y) };
};
const digestOf = (value: unknown): string =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex');

type Values = ReturnType<typeof parseArgs<{ options: typeof OPTIONS }>>['values'];

/** Opens the pack that the arguments name, asks, prints the answer and how long it took. */
async function answer(
  args: readonly string[],
  ask: (service: TerrainService, values: Values) => Promise<unknown>,
): Promise<number> {
  const { values, positionals } = parseArgs({
    args: [...args],
    options: OPTIONS,
    allowPositionals: true,
  });
  const [folder, more] = positionals;
  if (folder === undefined || more !== undefined) throw new Error('name one pack folder');
  if (!MODES.includes(values.blocks)) throw new Error('--blocks is bare, surface or structures');
  if (values.kernels !== 'wasm' && values.kernels !== 'ts') {
    throw new Error('--kernels is wasm or ts');
  }
  const threads = Number(values.threads);
  if (!Number.isInteger(threads) || threads < 1 || threads > 8) {
    throw new Error('--threads is 1 to 8');
  }
  const service = await openTerrain(folder, { threads, kernels: values.kernels });
  try {
    const started = performance.now();
    const found = await ask(service, values);
    const ms = performance.now() - started;
    console.log(JSON.stringify(found, null, 2));
    console.log(`digest ${digestOf(found)}`);
    console.log(`${ms.toFixed(1)} ms`);
    return 0;
  } finally {
    await service.dispose();
  }
}
const heightsOf = (values: Values) => ({
  observerHeightMm: mmOf(values.observer),
  targetHeightMm: mmOf(values.target),
  blockMode: values.blocks as BlockMode,
  isCurved: !values.flat,
});
const must = <T>(result: { ok: true; value: T } | { ok: false; error: { code: string } }): T => {
  if (!result.ok) throw new Error(result.error.code);
  return result.value;
};

/** `terrain:los <pack> --a e,n --b e,n`. */
export const runTerrainLos = (args: readonly string[]): Promise<number> =>
  answer(args, async (service, values) => {
    const ends = { a: placeOf(values.a, 'a'), b: placeOf(values.b, 'b') };
    return must(await service.lineOfSight({ ...ends, ...heightsOf(values), isBothWays: true }));
  });

/** `terrain:profile <pack> --a e,n --b e,n`. */
export const runTerrainProfile = (args: readonly string[]): Promise<number> =>
  answer(args, async (service, values) => {
    const ends = { a: placeOf(values.a, 'a'), b: placeOf(values.b, 'b') };
    const { groundMm, objectMm, ...line } = must(await service.profile(ends));
    const known = groundMm.filter((mm) => mm !== null);
    return {
      ...line,
      ...{ stations: groundMm.length, unknown: groundMm.length - known.length },
      ...{ lowestMm: Math.min(...known), highestMm: Math.max(...known) },
      heights: digestOf([groundMm, objectMm]),
    };
  });

/** `terrain:viewshed <pack> --at e,n [--radius 800] [--exact]`. */
export const runTerrainViewshed = (args: readonly string[]): Promise<number> =>
  answer(args, async (service, values) => {
    const layers: unknown[] = [];
    const run = service.viewshed(
      {
        ...{ observer: placeOf(values.at, 'at'), radiusMm: mmOf(values.radius) },
        ...heightsOf(values),
        method: values.exact ? 'exact' : 'rays',
      },
      ({ isPreview, band, level, cols, rows, counts, offset, release }) => {
        const texels = u32At(service.memory, offset, cols * rows);
        const cells = createHash('sha256').update(texels).digest('hex');
        layers.push({ isPreview, band, level, cols, rows, counts, cells });
        release();
      },
    );
    must(await run.done);
    return layers;
  });
