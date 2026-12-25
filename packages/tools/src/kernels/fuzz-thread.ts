/**
 * Entry file of a Node worker thread of `kernel:fuzz` (M2 plan 10.3).
 *
 * @remarks
 * Owns: random terrain and random calls, made with both kernel sets on two memories with the same bytes, and
 * comparing the status, the counters and every byte that a call writes.
 * Does not own: how long it runs and the report (`fuzz.ts`).
 * Runs in: a Node worker thread (Node 24 and 26), started from a `.ts` file by Node's type stripping.
 *
 * Terrain `n` of a seed depends on these two numbers only, so a difference is found again with the same seed.
 */
import { parentPort, workerData } from 'node:worker_threads';
import { deflateRawSync } from 'node:zlib';
import {
  CLASSIFY_PARAMS,
  EXPOSURE_PARAMS,
  EXPOSURE_VIEW,
  FIXED_BYTES,
  LOS_OUT,
  LOS_PAIR,
  LOS_PARAMS,
  SAMPLE_PARAMS,
  SIZES,
  SLOPE_PARAMS,
  VIEWSHED_PARAMS,
  WORKER_CONTEXT,
} from '@miltiadis/domain/layout';
import { seededInts, type SeededInts } from '@miltiadis/domain/testing';
import {
  attachKernels,
  captureCall,
  createTerrainMemory,
  scratchOffset,
  STATUS,
  u32At,
  u8At,
  writeCapture,
  writeRecord,
  type KernelName,
} from '@miltiadis/terrain/kernels';
import { putFrame, type FrameSpec, type LayerSpec } from '@miltiadis/terrain/testing/frame';
import { compileModule } from '../bench/cases/kernels.ts';

/** What every thread is told. */
export interface FuzzJob {
  readonly seed: number;
  readonly milliseconds: number;
  /** Word 0 is the number of the next terrain. */
  readonly next: SharedArrayBuffer;
}

/** What one thread did, and the first call that differed. */
export interface FuzzResult {
  readonly worlds: number;
  readonly calls: readonly (readonly [KernelName, number])[];
  readonly difference: {
    readonly terrain: number;
    readonly what: string;
    readonly capture: Uint8Array;
  } | null;
}

const POOL_BLOCKS = 16;
const HEAP_PAGES = 64;
const HEAP = FIXED_BYTES + POOL_BLOCKS * SIZES.poolBlockBytes;
/** From flat land to the highest differences on earth, in centimetres. */
const RELIEFS_CM = [3, 100, 2000, 30_000, 600_000] as const;
/** Quarter metres of what stands on the ground; 255 stands for "not known". */
const OBJECTS = [8, 60, 254] as const;

const job = workerData as FuzzJob & { readonly gate: SharedArrayBuffer };
const module = await compileModule();
const benches = [{ module }, {}].map((options) => {
  const memory = createTerrainMemory({ poolBlocks: POOL_BLOCKS, heapPages: HEAP_PAGES });
  if (!memory.ok) throw new Error(memory.error.code);
  const attached = attachKernels(memory.value, options);
  if (!attached.ok) throw new Error(attached.error.code);
  return { ...attached.value, memory: memory.value };
});
if (benches[0]?.set.id !== 'wasm' || benches[1]?.set.id !== 'ts') {
  throw new Error('kernel:fuzz needs both kernel sets');
}

/** The place of the record of every call; both sets are the first worker of their memory. */
const PARAMS = scratchOffset(benches[0].workerIndex);

/** Hills with steps and holes: neighbours are alike, as on land. */
function layer(
  ints: SeededInts,
  cols: number,
  rows: number,
  range: number,
  floor: number,
): LayerSpec {
  const holes = ints.below(3) === 0 ? 40 : 0;
  const grain = 1 + ints.below(24);
  const width = Math.ceil(cols / grain) + 2;
  const knots = Array.from({ length: width * (Math.ceil(rows / grain) + 2) }, () =>
    ints.below(range + 1),
  );
  const isSteps = ints.below(3) === 0;
  const cells = Array.from({ length: cols * rows }, (_, i) => {
    const [x, y] = [i % cols, Math.floor(i / cols)];
    if (holes > 0 && ints.below(10_000) < holes) return null;
    const at = Math.floor(y / grain) * width + Math.floor(x / grain);
    const [sw = 0, se = 0, nw = 0, ne = 0] = [at, at + 1, at + width, at + width + 1].map(
      (knot) => knots[knot],
    );
    if (isSteps) return floor + sw;
    const [u, v] = [x % grain, y % grain];
    const south = sw * (grain - u) + se * u;
    const north = nw * (grain - u) + ne * u;
    return floor + Math.floor((south * (grain - v) + north * v) / (grain * grain));
  });
  return { cols, cells };
}

function frameOf(ints: SeededInts): FrameSpec {
  // A few frames cross the edges of tiles.
  const side = (): number => (ints.below(4) === 0 ? 480 + ints.below(120) : 3 + ints.below(200));
  const [cols, rows] = [side(), side()];
  const objects = () => {
    const range = OBJECTS[ints.below(OBJECTS.length)] ?? 8;
    return ints.below(2) === 0 ? null : layer(ints, cols, rows, range, 0);
  };
  const relief = RELIEFS_CM[ints.below(RELIEFS_CM.length)] ?? 100;
  return {
    cols,
    rows,
    ground: layer(ints, cols, rows, relief, ints.below(200_000) - 50_000),
    surface: objects(),
    canopy: objects(),
    ranks: [ints.below(16), ints.below(16), ints.below(16)],
  };
}

const calls = new Map<KernelName, number>();

/** Makes one call with both sets; says how they differ, or null. */
function compare(kernel: KernelName, params: number): string | null {
  calls.set(kernel, (calls.get(kernel) ?? 0) + 1);
  const found = benches.map(({ memory, set, ctx }) => {
    const counters = u32At(memory, ctx + WORKER_CONTEXT.counters, 48);
    // Only what this call adds: the self-test at the start counted too.
    const before = counters.slice();
    const status = set[kernel](ctx, params);
    return {
      status,
      outputs: captureCall(memory, kernel, params, status).outputs,
      counters: counters.map((count, i) => count - (before[i] ?? 0)).join(),
    };
  });
  const [wasm, ts] = found;
  if (wasm === undefined || ts === undefined) return null;
  if (wasm.status !== ts.status) {
    return `${kernel}: status ${String(wasm.status)} and ${String(ts.status)}`;
  }
  for (const [i, { data, offset }] of wasm.outputs.entries()) {
    const other = ts.outputs[i]?.data ?? new Uint8Array();
    if (Buffer.compare(data, other) !== 0) {
      const at = data.findIndex((byte, b) => byte !== other[b]);
      return `${kernel}: output ${String(i)} at ${String(offset)}, byte ${String(at)}`;
    }
  }
  return wasm.counters === ts.counters ? null : `${kernel}: counters`;
}

/** The calls of one terrain; gives the first difference. */
function play(ints: SeededInts): { readonly what: string; readonly kernel: KernelName } | null {
  const spec = frameOf(ints);
  const { cols, rows } = spec;
  const pages = benches.map(({ memory }) => putFrame(memory, spec))[0];
  if (pages === undefined) return null;
  const params = PARAMS;
  const margins = params + 1024;
  const cellMm = [250, 1000, 2000, 16_000, 30_000, 256_000][ints.below(6)] ?? 1000;
  const cell = (): [number, number] => [ints.below(cols), ints.below(rows)];
  const heightMm = (): number => [0, 100, 1700, 25_000, 1_000_000][ints.below(5)] ?? 0;
  const own = Array.from({ length: 16 }, () => ints.below(20_000));
  const each = (write: (memory: (typeof benches)[number]['memory']) => void): void => {
    for (const { memory } of benches) write(memory);
  };
  const record = (
    kernel: KernelName,
    fields: Parameters<typeof writeRecord>[2],
    values: Record<string, number>,
  ): { readonly what: string; readonly kernel: KernelName } | null => {
    each((memory) => {
      writeRecord(memory, params, fields, values);
      u32At(memory, margins, 16).set(own);
    });
    const what = compare(kernel, params);
    if (what !== null) return { what, kernel };
    // One word of the record is wrong now and then: both refuse, or both take it.
    if (ints.below(8) !== 0 || kernel === 'classify') return null;
    const names = Object.keys(values).filter(
      (name) => !/^(blk|obj|ranks|out|dst|result)$/.test(name),
    );
    const name = names[ints.below(names.length)] ?? '';
    const wrong = [0, 1, 0xffff_ffff, 0x8000_0000, ints.nextU32()][ints.below(5)] ?? 0;
    // Pages and places that lie in the memory by chance would read what no terrain is.
    if (/Page$|^(points|pairs|margins|views|viewCount)$/.test(name)) return null;
    each((memory) => {
      writeRecord(memory, params, fields, { ...values, [name]: wrong });
    });
    const refused = compare(kernel, params);
    return refused === null
      ? null
      : { what: `${refused}, with ${name} = ${String(wrong)}`, kernel };
  };

  const pairs = params + 2048;
  const count = 1 + ints.below(24);
  const ends = Array.from({ length: count }, () => [...cell(), ...cell()]);
  const eyes = ends.map(() => [
    heightMm(),
    heightMm(),
    ints.below(2) === 0 ? -1 : heightMm(),
    heightMm(),
  ]);
  each((memory) => {
    ends.forEach(([ax = 0, ay = 0, bx = 0, by = 0], i) => {
      const [eyeAMm = 0, tgtBMm = 0, eyeBMm = 0, tgtAMm = 0] = eyes[i] ?? [];
      const pair = { ax, ay, bx, by, eyeAMm, tgtBMm, eyeBMm, tgtAMm };
      writeRecord(memory, pairs + i * LOS_PAIR.BYTES, LOS_PAIR, pair);
    });
  });
  const sights = {
    ...pages,
    cols,
    rows,
    margins,
    pairs,
    count,
    cellMm,
    out: HEAP,
    outBytes: 2 * count * LOS_OUT.BYTES,
    flags: ints.below(4),
  };
  const points = pairs;
  const [first = [0, 0, 0, 0]] = ends;
  const [ax = 0, ay = 0, bx = 0, by = 0] = first;
  const steps = Math.max(Math.abs(ax - bx), Math.abs(ay - by));

  const radius = 1 + ints.below(Math.min(200, Math.max(cols, rows)));
  const [obsCol, obsRow] = cell();
  const [winCol, winRow] = [Math.max(0, obsCol - radius), Math.max(0, obsRow - radius)];
  const winCols = Math.min(cols, obsCol + radius + 1) - winCol;
  const winRows = Math.min(rows, obsRow + radius + 1) - winRow;
  const cells = winCols * winRows;
  const [out, ranks] = [HEAP + 4 * cells, HEAP + 8 * cells];
  const obj = ranks + 64;
  const sectors = 1 + ints.below(6);
  const limit = (): number => ints.below(2001) - 1000;
  const isCurved = ints.below(2);
  const isLimited = ints.below(4) === 0 ? 2 : 0;
  const isHighest = ints.below(4) === 0 ? 4 : 0;
  const targetMm = ints.below(3) === 0 ? 0xffff_ffff : heightMm();
  const view = {
    ...pages,
    meanPage: pages.groundPage,
    cols,
    rows,
    cellMm,
    obsCol,
    obsRow,
    winCol,
    winRow,
    winCols,
    winRows,
    blk: HEAP,
    obj,
    ranks,
    out,
    eyeMm: heightMm(),
    radiusCells: radius,
    innerRadiusCells: ints.below(3) === 0 ? ints.below(radius) : 0,
    limLx: limit(),
    limLy: limit(),
    limRx: limit(),
    limRy: limit(),
    sectorsPerOctant: sectors,
    targetMm,
    margins,
  };
  const flags = isCurved + isLimited + isHighest;
  const all = { first: 0, end: winRows };
  /** The same viewshed three times in an area beside and over it. */
  const countObservers = (): ReturnType<typeof record> => {
    const views = Math.ceil((obj + 5 * cells) / 4) * 4;
    const area = { cols: 1 + ints.below(2 * radius), rows: 1 + ints.below(2 * radius) };
    const places = [0, 1, 2].map(() => ({
      col: ints.below(4 * radius) - 2 * radius,
      row: ints.below(4 * radius) - 2 * radius,
    }));
    each((memory) => {
      places.forEach((place, i) => {
        const size = { texels: out, cols: winCols, rows: winRows };
        writeRecord(memory, views + i * EXPOSURE_VIEW.BYTES, EXPOSURE_VIEW, { ...size, ...place });
      });
    });
    return record('exposure', EXPOSURE_PARAMS, {
      views,
      viewCount: 3,
      out: views + 3 * EXPOSURE_VIEW.BYTES,
      ...area,
      first: 0,
      end: area.rows,
      targetMm: heightMm(),
      margins,
    });
  };
  const texels = { texels: out, count: cells, out: obj + 4 * cells, result: params + 512, margins };

  return (
    record('losBatch', LOS_PARAMS, sights) ??
    (steps === 0
      ? null
      : record('losProfile', LOS_PARAMS, { ...sights, count: 1, outBytes: 8 * (steps + 1) })) ??
    record('windowBuild', VIEWSHED_PARAMS, { ...view, ...all, flags }) ??
    record('viewshedR2', VIEWSHED_PARAMS, { ...view, flags, first: 0, end: 8 * sectors }) ??
    record('classify', CLASSIFY_PARAMS, { ...texels, targetMm: heightMm() }) ??
    countObservers() ??
    // Sight lines bring the curvature themselves, and take no window of highest cells.
    record('windowBuild', VIEWSHED_PARAMS, { ...view, ...all, flags: isLimited }) ??
    record('viewshedR3', VIEWSHED_PARAMS, { ...view, ...all, flags: isCurved + isLimited }) ??
    record('classify', CLASSIFY_PARAMS, { ...texels, targetMm: heightMm() }) ??
    record('slope', SLOPE_PARAMS, {
      groundPage: pages.groundPage,
      cols,
      rows,
      cellMm,
      tileCol: obsCol >> 9,
      tileRow: obsRow >> 9,
      dst: HEAP,
      result: params + 512,
    }) ??
    samples(points)
  );

  function samples(at: number): ReturnType<typeof record> {
    const asked = 2 + ints.below(200);
    const places = Array.from({ length: 2 * asked }, (_, i) =>
      ints.below((i % 2 === 0 ? cols : rows) * Math.min(cellMm, 4_000_000)),
    );
    each((memory) => {
      u32At(memory, at, places.length).set(places);
    });
    const values = {
      ...pages,
      points: at,
      count: asked,
      out: HEAP,
      cols,
      rows,
      cellMm,
    };
    return (
      record('samplePoints', SAMPLE_PARAMS, values) ?? record('profile', SAMPLE_PARAMS, values)
    );
  }
}

parentPort?.postMessage('ready');
Atomics.wait(new Int32Array(job.gate), 0, 0);
const until = performance.now() + job.milliseconds;
let worlds = 0;
let difference: FuzzResult['difference'] = null;
while (performance.now() < until && difference === null) {
  const terrain = Atomics.add(new Int32Array(job.next), 0, 1);
  // The bytes that no call has written yet are the same in both.
  for (const { memory } of benches) u8At(memory, HEAP, HEAP_PAGES * 65_536).fill(0xa5);
  const found = play(seededInts(Math.imul(terrain, 0x9e37_79b1) ^ job.seed));
  worlds += 1;
  if (found !== null) {
    const params = PARAMS;
    const [{ memory }] = benches as [(typeof benches)[number]];
    const capture = captureCall(memory, found.kernel, params, STATUS.ok);
    difference = { terrain, what: found.what, capture: writeCapture(capture, deflateRawSync) };
  }
}
const result: FuzzResult = { worlds, calls: [...calls], difference };
parentPort?.postMessage(result);
