import {
  createSha256,
  gridFrameOf,
  GRID_TILE_CELLS,
  ok,
  tilesAtLevel,
  type GridFrame,
} from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { TILE_FLAG, tileKey } from '../gridstore/format.ts';
import { createGridWriter } from '../gridstore/writer.ts';
import { attachKernels } from '../kernels/fallback.ts';
import { classOf } from '../kernels/ts/classify.ts';
import { COUNTERS } from '@miltiadis/domain/layout';
import { createTerrainMemory } from '../memory/create-memory.ts';
import { u32At, u8At } from '../memory/views.ts';
import type { ByteSource } from '../ports/byte-source.ts';
import { analyticGround, type GroundCm } from '../testing/analytic.ts';
import { builtKernels } from '../testing/index.ts';
import { createInlinePool } from './inline-pool.ts';
import type { PackDescriptor } from './pack.ts';
import type { ViewshedLayer, ViewshedRequest } from './requests.ts';
import { exposureArea } from './exposure-area.ts';
import { createTerrainService } from './terrain-service.ts';

const COLS = GRID_TILE_CELLS;
/** 1,000 m on a side with cells of 1 m: four tiles, then one. */
const FRAME: GridFrame = gridFrameOf(
  {
    utmZone: 34,
    hemisphere: 'N',
    originEastingM: 740_000,
    originNorthingM: 4_260_000,
    widthM: 1000,
    heightM: 1000,
  } as Parameters<typeof gridFrameOf>[0],
  1000,
);

/** 22 km of 1 m cells, one tile high: longer than a sight line may have steps. */
const STRIP: GridFrame = gridFrameOf(
  {
    utmZone: 34,
    hemisphere: 'N',
    originEastingM: 740_000,
    originNorthingM: 4_260_000,
    widthM: 22_016,
    heightM: 512,
  } as Parameters<typeof gridFrameOf>[0],
  1000,
);

/** The bytes of a finished file: its head, then the payloads. */
function wholeFile(
  writer: ReturnType<typeof createGridWriter>,
  payloads: readonly Uint8Array[],
): Uint8Array {
  const { head, fileBytes } = writer.finish();
  const bytes = new Uint8Array(fileBytes);
  bytes.set(head);
  let at = head.length;
  for (const payload of payloads) {
    bytes.set(payload, at);
    at += payload.length;
  }
  return bytes;
}

/** A grid file of the ground, whose coarse level takes every second cell. */
function groundFile(
  ground: GroundCm,
  levels: readonly number[] = [0, 1],
  frame = FRAME,
): Uint8Array {
  const tiles = levels.flatMap((level) => {
    const side = tilesAtLevel(frame.cols, level);
    const count = side * tilesAtLevel(frame.rows, level);
    return Array.from({ length: count }, (_, tile) => ({ level, tile, side }));
  });
  const spec = { layer: 'elevation', frame, planes: ['value'] } as const;
  const writer = createGridWriter({ ...spec, tileCount: tiles.length }, createSha256());
  const payloads = tiles.map(({ level, tile, side }) => {
    const cells = Uint16Array.from({ length: COLS * COLS }, (_, i) => {
      const col = ((i % COLS) + COLS * (tile % side)) << level;
      const row = ((i >> 9) + COLS * ((tile / side) | 0)) << level;
      return col >= frame.cols || row >= frame.rows ? 0xffff : (ground(col, row) ?? 0xffff);
    });
    const flags = TILE_FLAG.hasNoData;
    const facts = { key: tileKey(0, level, tile), base: 0, shift: 0, sourceIx: 0, flags };
    return writer.add({ ...facts, cells }, null);
  });
  return wholeFile(writer, payloads);
}

/**
 * A row of houses 10 m high, two of three with trees on them, as the builder writes it: every cell on the
 * native level, the highest above it, and the trees on the native level alone.
 */
function objectsFile(layer: 'surface' | 'canopy' | 'landcover', quarterM = 40): Uint8Array {
  const levels = layer === 'surface' ? [0, 1] : [0];
  const tiles = levels.flatMap((level) => {
    const side = tilesAtLevel(FRAME.cols, level);
    return Array.from({ length: side * side }, (_, tile) => ({ level, tile, side }));
  });
  const planes = layer === 'surface' ? (['value', 'max'] as const) : (['value'] as const);
  const spec = { layer, frame: FRAME, planes, tileCount: tiles.length };
  const writer = createGridWriter(spec, createSha256());
  const payloads = tiles.map(({ level, tile, side }) => {
    const cells = Uint8Array.from({ length: COLS * COLS }, (_, i) => {
      const col = ((i % COLS) + COLS * (tile % side)) << level;
      const row = ((i >> 9) + COLS * ((tile / side) | 0)) << level;
      const isObject = col >= 460 && col < 464 && (layer === 'surface' || row >= 500);
      return isObject ? quarterM : 0;
    });
    const facts = { key: tileKey(level === 0 ? 0 : 1, level, tile), base: 0, shift: 0 };
    return writer.add({ ...facts, sourceIx: 0, flags: 0, cells }, null);
  });
  return wholeFile(writer, payloads);
}

const FILES: Readonly<Record<string, Uint8Array>> = {
  ridge: groundFile(analyticGround.ridge),
  flat: groundFile(analyticGround.plane),
  surface: objectsFile('surface'),
  open: objectsFile('surface', 0),
  canopy: objectsFile('canopy'),
  cover: objectsFile('landcover'),
  hole: groundFile(analyticGround.hole),
  coarse: groundFile(analyticGround.plane, [1]),
  strip: groundFile(() => 10_000, [0, 1], STRIP),
  // A wall 10 m high in the middle of a strip with better heights.
  wall: groundFile((col, row) => (col >= 450 && col < 550 ? analyticGround.wall(col, row) : null)),
};
const packOf = (file: string, errorMm: number | null = 100, frame = FRAME): PackDescriptor => ({
  frame,
  files: [{ file, bytes: FILES[file]?.length ?? 0, nativeLevel: 0 }],
  errorsMm: [errorMm],
});

/** A service with two loops on this thread and a pack open. */
async function serviceOf(
  file = 'ridge',
  errorMm: number | null = 100,
  heapPages = 160,
  { poolBlocks = 32, frame = FRAME } = {},
) {
  const memory = createTerrainMemory({ poolBlocks, heapPages });
  if (!memory.ok) throw new Error(memory.error.code);
  const module = await builtKernels();
  const kernels = [0, 1].map(() => {
    const attached = attachKernels(memory.value, { module });
    if (!attached.ok) throw new Error(attached.error.code);
    return attached.value;
  });
  const bytes: ByteSource = {
    read(name, offset, dst) {
      dst.set(FILES[name]?.subarray(offset, offset + dst.length) ?? []);
      return Promise.resolve(ok(undefined));
    },
  };
  const pool = createInlinePool(kernels, bytes);
  const service = createTerrainService({ memory: memory.value, pool, bytes });
  expect(await service.openPack(packOf(file, errorMm, frame))).toEqual(ok(undefined));
  const calls = (): number =>
    kernels.reduce((sum, { counters }) => sum + (counters[COUNTERS.kernelCalls] ?? 0), 0);
  return { service, calls };
}

/** The centre of a cell. */
const at = (col: number, row: number) => ({ xMm: 1000 * col + 500, yMm: 1000 * row + 500 });
const VIEW: ViewshedRequest = {
  observer: at(420, 500),
  observerHeightMm: 2000,
  targetHeightMm: 1500,
  radiusMm: 200_000,
  blockMode: 'surface',
  isCurved: false,
};

test(
  'a line over the ridge is hidden by its crest, both ways, and the heights along it are those of the ground',
  { tags: ['hot:los', 'slow'] },
  async () => {
    const { service } = await serviceOf();
    const heights = { observerHeightMm: 2000, targetHeightMm: 1500 };
    const found = await service.lineOfSight({
      a: at(420, 300),
      b: at(620, 300),
      ...heights,
      blockMode: 'surface',
      isCurved: false,
      isBothWays: true,
      hasProfile: true,
    });
    if (!found.ok) throw new Error(found.error.code);
    const { fromA, fromB, profile, ...line } = found.value;
    expect(line).toMatchObject({ level: 0, cellMm: 1000, lengthMm: 200_000, from: at(420, 300) });
    // The crest, 20 m high, 80 m from A: the line stands 1.8 m above the ground there.
    expect(fromA).toMatchObject({ class: 'hidden', critDistMm: 80_000, marginMm: 50 });
    expect(fromA.minClearMm).toBe(1800 - 20_000);
    // 18 m up over 80 m, 200 m away: 2 + 45 m.
    expect(fromA.requiredMm).toBe(47_000);
    expect(fromB).toMatchObject({ class: 'hidden', critDistMm: 120_000 });
    expect(profile?.blockMm).toHaveLength(201);
    expect([profile?.blockMm[80], profile?.lineMm[0]]).toEqual([120_000, 102_000]);

    // The curve of the earth is in the answer, not in the heights: the line hangs, the ground stays.
    const far = { a: at(20, 300), b: at(980, 300), ...heights, blockMode: 'surface' } as const;
    const [flat, round] = [
      await service.lineOfSight({ ...far, isCurved: false, hasProfile: true }),
      await service.lineOfSight({ ...far, isCurved: true, hasProfile: true }),
    ];
    if (!flat.ok || !round.ok) throw new Error('no line');
    expect(round.value.profile?.blockMm).toEqual(flat.value.profile?.blockMm);
    expect([flat.value.dropMm, round.value.dropMm]).toEqual([0, 61]);
    const middle = [flat, round].map(({ value }) => value.profile?.lineMm[480] ?? 0);
    expect((middle[0] ?? 0) - (middle[1] ?? 0)).toBe(15);

    const along = await service.profile({ a: at(420, 300), b: at(620, 300) });
    expect(along.ok && along.value.lengthMm).toBe(200_000);
    const top = along.ok ? along.value.groundMm.reduce((a, b) => ((a ?? 0) > (b ?? 0) ? a : b)) : 0;
    expect(top).toBeGreaterThan(119_500);
    const points = await service.heightsAt([at(500, 9), at(475, 700)]);
    expect(points).toMatchObject({ value: { groundMm: [120_000, 110_000], objectMm: [0, 0] } });

    // On even ground the gap is a metre and a half, which is certain unless the data is worse than that.
    const near = { a: at(100, 100), b: at(140, 130), ...heights, isCurved: false } as const;
    const sure = await service.lineOfSight({ ...near, blockMode: 'bare' });
    expect(sure).toMatchObject({ value: { fromA: { class: 'visible' }, lengthMm: 50_000 } });
    await service.openPack(packOf('ridge', 3600));
    const vague = await service.lineOfSight({ ...near, blockMode: 'bare' });
    expect(vague).toMatchObject({
      value: { fromA: { class: 'marginal-visible', marginMm: 1800 } },
    });
    await service.openPack(packOf('ridge', null));
    const unstated = await service.lineOfSight({ ...near, blockMode: 'bare' });
    expect(unstated).toMatchObject({ value: { fromA: { class: 'visible', marginMm: null } } });
    await service.dispose();
  },
);

test(
  'many places looked at from one in one question have the classes of a sight line to each',
  { tags: ['hot:los', 'slow'] },
  async () => {
    const { service } = await serviceOf('ridge', 3600);
    const heights = { observerHeightMm: 2000, targetHeightMm: 1500 };
    const rules = { ...heights, blockMode: 'bare', isCurved: false } as const;
    // Beside the observer, before the crest and behind it; more of them than one chunk takes.
    const targets = Array.from({ length: 300 }, (_, i) => at(420 + i, 300 + (i >> 3)));
    const found = await service.sightsFrom({ ...rules, observer: at(420, 300), targets });
    if (!found.ok) throw new Error(found.error.code);
    expect(found.value).toMatchObject({ level: 0, cellMm: 1000 });
    const { classes } = found.value;
    expect(classes.slice(0, 2)).toEqual(['visible', 'visible']);
    const some = [2, 40, 75, 127, 128, 129, 200, 299];
    const single = await Promise.all(
      some.map((i) =>
        service.lineOfSight({ ...rules, a: at(420, 300), b: targets[i] ?? at(0, 0) }),
      ),
    );
    expect(some.map((i) => classes[i])).toEqual(
      single.map((one) => one.ok && one.value.fromA.class),
    );
    expect(new Set(classes).size).toBeGreaterThan(2);
    const outside = { ...rules, observer: at(420, 300), targets: [at(5000, 0)] };
    expect(await service.sightsFrom(outside)).toMatchObject({ error: { code: 'terrain.outside' } });
    await service.dispose();
  },
);

test(
  'a viewshed comes as a preview, then exactly; the same request again runs no ray, and its bytes stay while they are held',
  { tags: ['hot:view', 'slow'] },
  async () => {
    const { service, calls } = await serviceOf();
    const layers: ViewshedLayer[] = [];
    const ask = async (request: ViewshedRequest): Promise<ViewshedLayer[]> => {
      const got: ViewshedLayer[] = [];
      const run = service.viewshed(request, (layer) => got.push(layer), { stream: 2 });
      expect(await run.done).toEqual(ok(undefined));
      layers.push(...got);
      return got;
    };
    const [preview, full] = await ask(VIEW);
    expect([preview?.isPreview, preview?.level, full?.isPreview, full?.level]).toEqual([
      true,
      1,
      false,
      0,
    ]);
    const { cols = 0, rows = 0, counts, offset = 0 } = full ?? {};
    expect([cols, rows, full?.originCol, full?.originRow]).toEqual([401, 401, 220, 300]);
    const texels = u32At(service.memory, offset, cols * rows);
    /** What a target must have above the ground to be seen, in centimetres. */
    const required = (col: number, row: number): number =>
      ((texels[(row - 300) * 401 + col - 220] ?? 0) << 16) >> 16;
    // Behind the crest as in the test above, 80 m of the way and 120 m past it.
    expect([required(499, 500) <= 0, required(619, 500)]).toEqual([true, 4678]);
    expect(counts?.seen).toBeGreaterThan(60_000);
    expect(counts?.hidden).toBeGreaterThan(20_000);
    expect(counts?.unknown).toBe(0);

    // The very same question costs nothing, and its answer still comes after the call.
    const first = calls();
    const repeated: ViewshedLayer[] = [];
    const run = service.viewshed(VIEW, (layer) => repeated.push(layer));
    expect(repeated).toHaveLength(0);
    expect(await run.done).toEqual(ok(undefined));
    expect(repeated[1]?.counts).toEqual(counts);
    expect(calls() - first).toBe(0);
    for (const layer of repeated) layer.release();

    const before = calls();
    const again = await ask({ ...VIEW, targetHeightMm: 60_000 });
    expect(again.map(({ isCached }) => isCached)).toEqual([true, true]);
    expect(again[1]?.counts.hidden).toBe(0);
    // The counts alone are taken again.
    expect(calls() - before).toBe(2);

    // A sight line to every cell agrees on nearly all of them.
    const [exact] = await ask({ ...VIEW, radiusMm: 100_000, method: 'exact' });
    const [, byRays] = await ask({ ...VIEW, radiusMm: 100_000 });
    const seen = [exact, byRays].map((layer) => layer?.counts.seen ?? 0);
    expect((seen[0] ?? 0) - (seen[1] ?? 0)).toBeLessThan(200);
    expect((seen[1] ?? 0) - (seen[0] ?? 0)).toBeLessThan(200);

    for (const layer of layers) layer.release();
    expect(() => {
      layers[0]?.release();
    }).toThrow('layers.hold');
    await service.openPack(packOf('hole'));
    expect(service.ledger().find(({ id }) => id === 'terrain.layers')?.usedBytes).toBe(0);
    const [, holed] = await ask({ ...VIEW, observer: at(150, 205), radiusMm: 100_000 });
    expect(holed?.counts.unknown).toBeGreaterThan(100);
    await service.dispose();
  },
);

test(
  'a count of several places holds the classes of each viewshed by itself, and one more place costs one viewshed',
  { tags: ['hot:view', 'slow'] },
  async () => {
    const { service } = await serviceOf();
    const { observer: west, observerHeightMm, radiusMm, ...given } = VIEW;
    const rest = { ...given, steps: [1, 2, 3] };
    // On either side of the ridge, and on its crest.
    const views = [west, at(580, 500), at(500, 620)].map((place) => ({
      observer: place,
      observerHeightMm,
      radiusMm,
    }));
    const two = await service.exposure({ ...rest, views: views.slice(0, 2) });
    const rays = service.counters().r2Samples;
    const three = await service.exposure({ ...rest, views });
    if (!two.ok || !three.ok) throw new Error('no answer');
    const once = service.counters().r2Samples;
    const run = service.viewshed({ ...VIEW, observer: at(500, 620) }, (layer) => {
      layer.release();
    });
    await run.done;
    // The preview of that viewshed is new, its cells are the ones that were counted.
    expect(service.counters().r2Samples - once).toBeLessThan((once - rays) / 4);

    const { cols, rows, originCol, originRow, offset, counts, byView, level } = three.value;
    expect([level, originCol, originRow, cols, rows]).toEqual([0, 220, 300, 561, 521]);
    // Each cell is counted once for every viewshed that sees it, whatever the others say.
    const [single = 0, twice = 0, thrice = 0] = counts;
    expect(single + 2 * twice + 3 * thrice).toBe(byView.reduce((sum, { seen }) => sum + seen, 0));
    expect(thrice).toBeGreaterThan(0);
    // One more place never takes a cell away from what is seen.
    const seenOf = ([one = 0, by2 = 0, by3 = 0]: readonly number[]): number => one + by2 + by3;
    expect(seenOf(counts)).toBeGreaterThanOrEqual(seenOf(two.value.counts));
    // One place alone has the classes of its viewshed.
    const alone = await service.exposure({ ...rest, views: views.slice(0, 1) });
    if (!alone.ok) throw new Error(alone.error.code);
    const [{ seen, marginal, hidden, unknown } = {}] = alone.value.byView;
    expect(alone.value.counts).toEqual([seen, 0, 0, marginal, hidden, unknown, 0]);
    expect(hidden).toBeGreaterThan(20_000);
    alone.value.release();
    const classes = u8At(service.memory, offset, cols * rows);
    const drawn = counts.map((_, at) =>
      classes.reduce((sum, one) => sum + (one === at ? 1 : 0), 0),
    );
    expect(drawn).toEqual(counts);
    // The ridge stands between the first two.
    expect(two.value.counts[1]).toBeLessThan((two.value.counts[0] ?? 0) / 4);

    for (const { value } of [two, three]) value.release();
    // The finest level on which no radius has more than 2,048 cells and the area fits; else none.
    const levelFor = (radii: readonly number[], apart = 0): number | undefined => {
      const viewsAt = (level: number) =>
        radii.map((radius, i) => ({
          cols: 65_536 >> level,
          rows: 65_536 >> level,
          obsCol: (20_000 + i * apart) >> level,
          obsRow: 20_000 >> level,
          radiusCells: radius >> level,
        }));
      return exposureArea(viewsAt, 0, 3)?.level;
    };
    expect([levelFor([2048]), levelFor([2050]), levelFor([20_000])]).toEqual([0, 1, undefined]);
    expect([levelFor([1000, 1000], 2000), levelFor([1000, 1000], 9000)]).toEqual([0, 1]);

    const refused = [
      { ...rest, views: [] },
      { ...rest, views: [{ observer: at(2000, 0), observerHeightMm, radiusMm }] },
    ];
    expect(await Promise.all(refused.map((request) => service.exposure(request)))).toEqual([
      { ok: false, error: { code: 'terrain.request' } },
      { ok: false, error: { code: 'terrain.outside' } },
    ]);
    // Nothing stays held: another pack gives all of it back.
    await service.openPack(packOf('flat'));
    expect(service.ledger().find(({ id }) => id === 'terrain.heap')?.usedBytes).toBe(0);
    await service.dispose();
  },
);

test(
  'a newer viewshed replaces the one that runs, and every request that cannot be answered says why',
  { tags: ['hot:view', 'slow'] },
  async () => {
    const { service } = await serviceOf('ridge', 100, 40);
    const shown: string[] = [];
    const show = (name: string) => (layer: ViewshedLayer) => {
      shown.push(`${name}${layer.isPreview ? ' preview' : ''}`);
      layer.release();
    };
    const small = { ...VIEW, radiusMm: 60_000 };
    const old = service.viewshed(small, show('old'), { stream: 2 });
    const other = service.viewshed({ ...small, observer: at(300, 300) }, show('other'), {
      stream: 2,
    });
    const last = service.viewshed({ ...small, observer: at(320, 300) }, show('last'), {
      stream: 2,
    });
    expect([await old.done, await other.done]).toEqual(
      [1, 2].map(() => ({ ok: false, error: { code: 'terrain.cancelled' } })),
    );
    expect(await last.done).toEqual(ok(undefined));
    expect(shown).toEqual(['last preview', 'last']);

    const code = async (request: Partial<ViewshedRequest>): Promise<string> => {
      const result = await service.viewshed({ ...small, ...request }, show('x')).done;
      return result.ok ? 'ok' : result.error.code;
    };
    expect(await code({ observer: at(1000, 5) })).toBe('terrain.outside');
    expect(await code({ radiusMm: 40_000_000 })).toBe('terrain.request');
    // 2.5 MB of heap hold no window of 801 cells a side.
    expect(await code({ radiusMm: 400_000 })).toBe('terrain.heap-full');
    // The longest range is within the limits in cells of every size: only the memory is short.
    expect(await code({ radiusMm: 30_000_000 })).toBe('terrain.heap-full');
    expect(await code({})).toBe('ok');

    const slopes = await service.slopeTiles([
      { level: 0, col: 0, row: 0 },
      { level: 0, col: 1, row: 1 },
    ]);
    // The flanks rise 2 in 5, which is above 36.4 % and below 44.5 %.
    expect(slopes.ok && slopes.value.map((tile) => [tile[470], tile[100]])).toEqual([
      [8, 0],
      [0, 0],
    ]);
    expect(await service.slopeTiles([{ level: 0, col: 2, row: 0 }])).toMatchObject({
      error: { code: 'terrain.outside' },
    });
    expect(await service.coverTiles([])).toMatchObject({ error: { code: 'terrain.no-grid' } });
    const both = ['ridge', 'cover'].flatMap((name) => packOf(name).files);
    expect(await service.openPack({ ...packOf('ridge'), files: both })).toEqual(ok(undefined));
    // The codes of the test's trees, from cell to cell; a tile of one code is held without its cells.
    const cover = await service.coverTiles([
      { level: 0, col: 0, row: 0 },
      { level: 0, col: 1, row: 1 },
    ]);
    const edge = 511 * 512 + 460;
    expect(cover.ok && cover.value.map((tile) => [tile[460], tile[edge - 1], tile[edge]])).toEqual([
      [0, 0, 40],
      [0, 0, 0],
    ]);
    expect(await service.coverTiles([{ level: 1, col: 0, row: 0 }])).toMatchObject({
      error: { code: 'terrain.outside' },
    });
    const point = { a: at(5, 5), b: at(5, 5), observerHeightMm: 0, targetHeightMm: 0 };
    expect(
      await service.lineOfSight({ ...point, blockMode: 'bare', isCurved: false }),
    ).toMatchObject({ error: { code: 'terrain.request' } });
    // A file of another frame is not of this pack.
    const wrong = { ...packOf('ridge'), frame: { ...FRAME, originEastingMm: 0 } };
    expect(await service.openPack(wrong)).toMatchObject({ error: { code: 'terrain.grid' } });
    expect(await code({})).toBe('terrain.no-grid');
    await service.dispose();
  },
);

test(
  'a patch changes what is seen, from inside it at its own level and from outside at that of the pack',
  { tags: ['hot:los', 'slow'] },
  async () => {
    const { service } = await serviceOf('coarse');
    const heights = { observerHeightMm: 2000, targetHeightMm: 1500 };
    const line = { ...heights, blockMode: 'bare', isCurved: false, b: at(700, 301) } as const;
    const seen = async (col: number) => {
      const found = await service.lineOfSight({ ...line, a: at(col, 301) });
      if (!found.ok) throw new Error(found.error.code);
      const { level, fromA } = found.value;
      return [level, fromA.class, fromA.marginMm];
    };
    const plain = packOf('coarse', 300);
    await service.openPack({ ...plain, files: plain.files.map((f) => ({ ...f, nativeLevel: 1 })) });
    expect([await seen(480), await seen(300)]).toEqual([
      [1, 'visible', 150],
      [1, 'visible', 150],
    ]);

    const wall = { file: 'wall', bytes: FILES['wall']?.length ?? 0, nativeLevel: 0 };
    const patch = { col0: 450, row0: 0, cols: 100, rows: 1000 };
    await service.openPack({
      ...plain,
      files: [
        { ...wall, firstSource: 1, patch },
        ...plain.files.map((f) => ({ ...f, nativeLevel: 1 })),
      ],
      errorsMm: [300, 100],
    });
    // Tiles that hold cells of both sources have the margin of the worse one.
    expect([await seen(480), await seen(300)]).toEqual([
      [0, 'hidden', 150],
      [1, 'hidden', 150],
    ]);
    const points = await service.heightsAt([at(500, 9), at(700, 9)]);
    expect(points).toMatchObject({ value: { level: 0, groundMm: [110_000, 100_000] } });
  },
);

test(
  'houses and trees hide what lies behind them, on the coarse levels too, which have no trees of their own',
  { tags: ['hot:view'] },
  async () => {
    const { service } = await serviceOf('flat');
    const files = ['flat', 'surface', 'canopy'].flatMap((name) => packOf(name).files);
    expect(await service.openPack({ ...packOf('flat'), files })).toEqual(ok(undefined));
    const hidden = async (blockMode: ViewshedRequest['blockMode']): Promise<number[]> => {
      const found: number[] = [];
      const run = service.viewshed({ ...VIEW, blockMode }, ({ counts, release }) => {
        found.push(counts.hidden);
        release();
      });
      expect(await run.done).toEqual(ok(undefined));
      return found;
    };
    const [[quickBare = -1, bare = -1], [quickAll = 0, all = 0], [quickSome = 0, some = 0]] = [
      await hidden('bare'),
      await hidden('surface'),
      await hidden('structures'),
    ];
    expect([quickBare, bare]).toEqual([0, 0]);
    expect(all).toBeGreaterThan(some);
    expect(some).toBeGreaterThan(0);
    // The quick answer knows no trees and lets them hide too, never less.
    expect(quickAll).toBeGreaterThan(0);
    expect(quickSome).toBe(quickAll);
  },
);

test(
  'a line of more cells than a sight line may have is answered from the next coarser level',
  { tags: ['hot:los', 'slow'] },
  async () => {
    const { service } = await serviceOf('strip', 100, 160, { poolBlocks: 256, frame: STRIP });
    const heights = { observerHeightMm: 2000, targetHeightMm: 2000 };
    const levelTo = async (col: number): Promise<number | undefined> => {
      const line = { a: at(10, 300), b: at(col, 300), blockMode: 'bare', isCurved: false } as const;
      const found = await service.lineOfSight({ ...line, ...heights });
      return found.ok ? found.value.level : undefined;
    };
    expect(await levelTo(10 + 20_480)).toBe(0);
    expect(await levelTo(11 + 20_480)).toBe(1);
  },
);

test(
  'what only an estimated house hides is probably hidden, and what the ground hides is dead ground, in every tool',
  { tags: ['hot:view', 'slow'] },
  async () => {
    const { service } = await serviceOf();
    const files = ['ridge', 'surface'].flatMap((name) => packOf(name).files);
    const measured = { ...packOf('ridge', 3600), files };
    const { observer, observerHeightMm, radiusMm, ...rest } = VIEW;
    const views = [{ observer, observerHeightMm, radiusMm }];
    /** The class of every cell in one mode, as a pack of measured heights gives it. */
    const classesOf = async (blockMode: ViewshedRequest['blockMode']): Promise<number[]> => {
      let classes: number[] = [];
      const run = service.viewshed({ ...VIEW, blockMode }, (layer) => {
        const texels = u32At(service.memory, layer.offset, layer.cols * layer.rows);
        const margins = new Array<number>(16).fill(1800);
        classes = Array.from(texels, (texel) => classOf(texel, VIEW.targetHeightMm, margins));
        expect(layer.overGroundOffset).toBeNull();
        layer.release();
      });
      expect(await run.done).toEqual(ok(undefined));
      return classes;
    };
    expect(await service.openPack(measured)).toEqual(ok(undefined));
    const [bare, all] = [await classesOf('bare'), await classesOf('surface')];
    const wanted = { seen: 0, marginal: 0, probablyHidden: 0, hidden: 0, unknown: 0 };
    all.forEach((object, i) => {
      const ground = bare[i];
      if (object === 0) return;
      if (ground === 4) wanted.hidden += 1;
      else if (object === 4) wanted.probablyHidden += 1;
      else if (object === 1) wanted.seen += 1;
      else wanted.marginal += 1;
    });
    expect(wanted.probablyHidden).toBeGreaterThan(5000);
    expect(wanted.hidden).toBeGreaterThan(5000);

    expect(await service.openPack({ ...measured, hasEstimates: true })).toEqual(ok(undefined));
    const found: ViewshedLayer[] = [];
    expect(await service.viewshed(VIEW, (layer) => found.push(layer)).done).toEqual(ok(undefined));
    expect(found[1]?.counts).toEqual(wanted);
    expect(found[1]?.overGroundOffset).not.toBeNull();
    // Over the bare ground alone nothing is estimated.
    expect(await classesOf('bare')).toEqual(bare);

    // A count of several places keeps what one of them sees over the bare ground apart from dead ground.
    const steps = [1];
    const several = await service.exposure({ ...rest, views, steps });
    if (!several.ok) throw new Error(several.error.code);
    const { seen, marginal, probablyHidden, hidden, unknown } = wanted;
    expect(several.value.byView).toEqual([wanted]);
    expect(several.value.counts).toEqual([seen, marginal, hidden, unknown, probablyHidden]);
    const drawn = u8At(service.memory, several.value.offset, all.length);
    expect(drawn.reduce((sum, one) => sum + (one === 4 ? 1 : 0), 0)).toBe(probablyHidden);

    // Lines: up the flank to the houses, behind the houses on it, and behind the crest.
    const targets = [at(459, 500), at(470, 500), at(560, 500)];
    const rules = { observerHeightMm, targetHeightMm: 1500, blockMode: 'surface' } as const;
    const line = { ...rules, isCurved: false } as const;
    const sights = await service.sightsFrom({ ...line, observer, targets });
    expect(sights.ok && sights.value.classes).toEqual(['visible', 'probably-hidden', 'hidden']);
    const [, behind = observer] = targets;
    const single = await service.lineOfSight({
      ...{ ...line, a: observer, b: behind, isBothWays: true, hasProfile: true },
    });
    expect(single).toMatchObject({
      value: {
        fromA: { class: 'probably-hidden', overGround: { firstBlockDistMm: null } },
        fromB: { class: 'probably-hidden' },
      },
    });
    // At the first house the flank is 4 m high, and the house 10 m on it.
    const profile = single.ok ? single.value.profile : null;
    expect([profile?.groundMm?.[40], profile?.blockMm[40]]).toEqual([104_000, 114_000]);
    several.value.release();
    for (const layer of found) layer.release();
    await service.openPack(packOf('flat'));
    expect(service.ledger().find(({ id }) => id === 'terrain.heap')?.usedBytes).toBe(0);
    await service.dispose();

    // The two runs take 33 pages side by side: in 28 the first layer steps out while the second is made.
    const { service: tight } = await serviceOf('ridge', 100, 28);
    await tight.openPack({ ...measured, hasEstimates: true });
    let counts: ViewshedLayer['counts'] | null = null;
    const run = tight.viewshed(VIEW, (layer) => {
      ({ counts } = layer);
      layer.release();
    });
    expect([await run.done, counts]).toEqual([ok(undefined), wanted]);
    await tight.openPack(packOf('flat'));
    expect(tight.ledger().find(({ id }) => id === 'terrain.heap')?.usedBytes).toBe(0);
    await tight.dispose();
  },
);

test(
  'in open country estimates change no byte of what is seen',
  { tags: ['hot:view'] },
  async () => {
    const { service } = await serviceOf();
    const texelsOf = async (pack: PackDescriptor) => {
      expect(await service.openPack(pack)).toEqual(ok(undefined));
      let texels: number[] = [];
      let counts: ViewshedLayer['counts'] | null = null;
      const run = service.viewshed(VIEW, (layer) => {
        texels = Array.from(u32At(service.memory, layer.offset, layer.cols * layer.rows));
        counts = layer.counts;
        layer.release();
      });
      expect(await run.done).toEqual(ok(undefined));
      return { texels, counts };
    };
    const bare = await texelsOf(packOf('ridge'));
    const files = ['ridge', 'open'].flatMap((name) => packOf(name).files);
    const estimated = await texelsOf({ ...packOf('ridge'), files, hasEstimates: true });
    expect(estimated).toEqual(bare);
    await service.dispose();
  },
);
