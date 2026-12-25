/**
 * Entry file of a Node worker thread that compares viewsheds by rays with sight lines to every cell (M2 plan
 * 10.2).
 *
 * @remarks
 * Owns: one thread's share of the observers: the viewsheds, the sight lines, and the counts that differ.
 * Does not own: which observers there are and the report (`view-agreement.ts`).
 * Runs in: a Node worker thread (Node 24 and 26), started from a `.ts` file by Node's type stripping.
 */
import { parentPort, workerData } from 'node:worker_threads';
import {
  CLASSIFY_PARAMS,
  FIXED_BYTES,
  LOS_OUT,
  LOS_PAIR,
  LOS_PARAMS,
  SIZES,
  VIEWSHED_PARAMS,
} from '@miltiadis/domain/layout';
import { seededInts } from '@miltiadis/domain/testing';
import { openTileCache, viewBands, type OpenGridFile, type ViewBand } from '@miltiadis/terrain';
import {
  attachKernels,
  createTerrainMemory,
  NO_PAGE,
  scratchOffset,
  STATUS,
  u32At,
  u8At,
  writeRecord,
  type KernelName,
} from '@miltiadis/terrain/kernels';
import { compileModule } from '../bench/cases/kernels.ts';
import { GridFile } from '@miltiadis/packs';
import {
  MODES,
  TARGETS_MM,
  type AgreementJob,
  type AgreementResult,
} from './view-agreement-job.ts';

const EYE_MM = 1700;
/** A made-up margin, the same for every source: 30 cm. */
const MARGIN_MM = 300;
const POOL_BLOCKS = 1400;
/** The window of 4,097 cells a side, with a word of texel, one of height and two bytes for each cell. */
const HEAP_PAGES = 3700;
const TILE = 512;
const NOT_COMPUTED = 0x7fff;

const job = workerData as AgreementJob & { gate: SharedArrayBuffer };
const memory = createTerrainMemory({ poolBlocks: POOL_BLOCKS, heapPages: HEAP_PAGES });
if (!memory.ok) throw new Error(memory.error.code);
const attached = attachKernels(memory.value, { module: await compileModule() });
if (!attached.ok) throw new Error(attached.error.code);
const { set, ctx, workerIndex } = attached.value;
const files = ['elevation', 'surface', 'canopy'].map((name) =>
  GridFile.open(`${job.folder}/${name}.tgs`),
);
const [first] = files;
if (first === undefined) throw new Error('no elevation');
const { frame } = first.header;
const cache = openTileCache(
  attached.value,
  {
    files: files.map(({ header, index }, i): OpenGridFile => ({
      file: String(i),
      header,
      index,
      sourceRanks: new Array<number>(16).fill(0),
    })),
    patches: [],
    nativeLevels: [0, 0, 0],
  },
  {
    read(file, offset, dst) {
      files[Number(file)]?.read(offset, dst);
      return Promise.resolve({ ok: true, value: undefined });
    },
  },
);

const params = scratchOffset(workerIndex);
const [result, margins] = [params + 256, params + 512];
u32At(memory.value, margins, 16).fill(MARGIN_MM);
const heap = FIXED_BYTES + POOL_BLOCKS * SIZES.poolBlockBytes;
const run = (kernel: KernelName, record: Parameters<typeof writeRecord>[2], values: object) => {
  writeRecord(memory.value, params, record, values as Record<string, number>);
  const status = set[kernel](ctx, params);
  if (status !== STATUS.ok) throw new Error(`${kernel}: status ${String(status)}`);
};

interface Box {
  readonly level: number;
  readonly winCol: number;
  readonly winRow: number;
  readonly winCols: number;
  readonly winRows: number;
}
/** Pins what the box needs of the planes, and gives the pages; the pins are given back by `release`. */
let pinned: number[] = [];
const release = (): void => {
  for (const word of pinned) cache.unpin(word);
  pinned = [];
};
const pin = async (box: Box, planes: readonly (readonly [kind: number, plane: number])[]) => {
  for (const [kind, plane] of planes) {
    for (let row = box.winRow >> 9; row <= (box.winRow + box.winRows - 1) >> 9; row += 1) {
      for (let col = box.winCol >> 9; col <= (box.winCol + box.winCols - 1) >> 9; col += 1) {
        const word = await cache.pin(cache.map.tile(kind, plane, box.level, col, row));
        if (!word.ok) throw new Error(word.error.code);
        pinned.push(word.value);
      }
    }
  }
};
const pageOf = (kind: number, plane: number, level: number): number =>
  cache.map.tile(kind, plane, level, 0, 0).page;

/** The pages of a mode at a level, from the plane of the values or of the highest cells. */
const pagesOf = (mode: number, level: number, plane: number) => ({
  groundPage: pageOf(0, plane, level),
  surfacePage: mode === 0 ? NO_PAGE : pageOf(1, plane, level),
  canopyPage: mode === 2 ? pageOf(2, plane, level) : NO_PAGE,
  meanPage: pageOf(0, 0, level),
});
const planesOf = (mode: number, plane: number): [number, number][] => [
  [0, plane],
  ...(plane === 0 ? [] : [[0, 0] as [number, number]]),
  ...(mode === 0 ? [] : [[1, plane] as [number, number]]),
  ...(mode === 2 ? [[2, plane] as [number, number]] : []),
];

const colsAt = (cells: number, level: number): number => Math.ceil(cells / 2 ** level);
/** The record of a viewshed of `band` around a cell of level 0, without its chunk. */
const viewOf = (mode: number, observer: readonly [number, number], band: ViewBand) => {
  const { level, radiusCells } = band;
  const [cols, rows] = [colsAt(frame.cols, level), colsAt(frame.rows, level)];
  const [obsCol, obsRow] = [observer[0] >> level, observer[1] >> level];
  const [winCol, winRow] = [Math.max(0, obsCol - radiusCells), Math.max(0, obsRow - radiusCells)];
  const winCols = Math.min(cols, obsCol + radiusCells + 1) - winCol;
  const winRows = Math.min(rows, obsRow + radiusCells + 1) - winRow;
  const cells = winCols * winRows;
  const box = { winCol, winRow, winCols, winRows };
  const call = {
    ...pagesOf(mode, level, band.isHighest ? 1 : 0),
    ...box,
    cols,
    rows,
    obsCol,
    obsRow,
    radiusCells,
    innerRadiusCells: band.innerRadiusCells,
    eyeMm: EYE_MM,
    sectorsPerOctant: 1,
    cellMm: 1000 * 2 ** level,
    flags: band.isHighest ? 5 : 1,
    blk: heap,
    out: heap + 4 * cells,
    obj: heap + 8 * cells,
    ranks: heap + 12 * cells,
    targetMm: 0xffff_ffff,
    margins,
  };
  return { box: { level, ...box }, cells, call };
};
type Asked = ReturnType<typeof viewOf>;
const buildAndWalk = ({ cells, call }: Asked): Uint32Array => {
  run('windowBuild', VIEWSHED_PARAMS, { ...call, first: 0, end: call.winRows });
  run('viewshedR2', VIEWSHED_PARAMS, { ...call, first: 0, end: 8 });
  return u32At(memory.value, call.out, cells);
};
/** The classes of the texels for a target. */
const classesOf = (cells: number, targetMm: number): Uint8Array => {
  const out = heap + 12 * cells + 1024;
  const texels = heap + 4 * cells;
  run('classify', CLASSIFY_PARAMS, { texels, count: cells, out, result, targetMm, margins });
  return u8At(memory.value, out, cells);
};

const zero = (n: number): number[] => new Array<number>(n).fill(0);
const found: AgreementResult = {
  classes: MODES.map(() => TARGETS_MM.map(() => Array.from({ length: 16 }, () => zero(16)))),
  differences: MODES.map(() => zero(102)),
  bands: Array.from({ length: 4 }, () => TARGETS_MM.map(() => [0, 0, 0])),
};
const add = (list: number[] | undefined, at: number): void => {
  if (list !== undefined) list[at] = (list[at] ?? 0) + 1;
};
const requiredOf = (texel: number): number => (texel << 16) >> 16;
const next = new Int32Array(job.next);
/** A place for observer `n` at least `margin` cells from the edges, the same on every run. */
const placeOf = (n: number, margin: number, seed: number): [number, number] => {
  const ints = seededInts(seed + n);
  return [
    margin + ints.below(frame.cols - 2 * margin),
    margin + ints.below(frame.rows - 2 * margin),
  ];
};

parentPort?.on('message', () => undefined);
parentPort?.postMessage('ready');
Atomics.wait(new Int32Array(job.gate), 0, 0);

for (;;) {
  const n = Atomics.add(next, 0, 1);
  if (n >= job.observers) break;
  const observer = placeOf(n, job.radius, 0x6167_7265);
  for (const [mode] of MODES.entries()) {
    const band = {
      level: 0,
      radiusCells: job.radius,
      innerRadiusCells: 0,
      isHighest: false,
    };
    const asked = viewOf(mode, observer, band);
    await pin(asked.box, planesOf(mode, 0));
    const byRays = buildAndWalk(asked).slice();
    const { cells, call } = asked;
    const raysAt = TARGETS_MM.map((mm) => classesOf(cells, mm).slice());
    // The sight lines add the curvature themselves.
    run('windowBuild', VIEWSHED_PARAMS, { ...call, flags: 0, first: 0, end: call.winRows });
    const rows: number[] = [];
    for (let row = n % job.everyRow; row < call.winRows; row += job.everyRow) {
      run('viewshedR3', VIEWSHED_PARAMS, { ...call, first: row, end: row + 1 });
      rows.push(row);
    }
    const bySights = u32At(memory.value, call.out, cells);
    for (const row of rows) {
      for (let i = row * call.winCols; i < (row + 1) * call.winCols; i += 1) {
        const [ray, sight] = [requiredOf(byRays[i] ?? 0), requiredOf(bySights[i] ?? 0)];
        if (ray === NOT_COMPUTED || ray <= -32_767 || sight <= -32_767) continue;
        add(found.differences[mode], Math.min(101, Math.abs(ray - sight)));
      }
    }
    TARGETS_MM.forEach((mm, target) => {
      const rays = raysAt[target];
      const sights = classesOf(cells, mm);
      for (const row of rows) {
        for (let i = row * call.winCols; i < (row + 1) * call.winCols; i += 1) {
          add(found.classes[mode]?.[target]?.[rays?.[i] ?? 0], sights[i] ?? 0);
        }
      }
    });
    release();
  }
}

for (;;) {
  const n = Atomics.add(next, 1, 1);
  if (n >= job.bandObservers) break;
  const observer = placeOf(n, job.bandRadius, 0x6261_6e64);
  const ints = seededInts(0x6365_6c6c + n);
  const bands = viewBands(0, job.bandRadius, frame.levelCount - 1);
  for (const [number, band] of bands.entries()) {
    const asked = viewOf(1, observer, band);
    await pin(asked.box, planesOf(1, band.isHighest ? 1 : 0));
    const texels = buildAndWalk(asked).slice();
    release();
    // Cells of level 0 in the ring that this band alone answers.
    const side = 2 ** band.level;
    const inner = number === 0 ? 2 : 2048 * 2 ** (band.level - 1);
    const outer = Math.min(job.bandRadius, 2048 * side);
    const pairs: [col: number, row: number, required: number][] = [];
    while (pairs.length < job.bandCells) {
      const [x, y] = [ints.below(2 * outer + 1) - outer, ints.below(2 * outer + 1) - outer];
      const square = x * x + y * y;
      if (square < inner * inner || square > (outer - 2 * side) ** 2) continue;
      const [col, row] = [observer[0] + x, observer[1] + y];
      const at =
        ((row >> band.level) - asked.call.winRow) * asked.call.winCols +
        (col >> band.level) -
        asked.call.winCol;
      pairs.push([col, row, requiredOf(texels[at] ?? 0)]);
    }
    // One sight line at a time, with the tiles that its box touches.
    for (const [col, row, required] of pairs) {
      const [west, south] = [Math.min(col, observer[0]), Math.min(row, observer[1])];
      const box = {
        level: 0,
        winCol: west,
        winRow: south,
        winCols: Math.abs(col - observer[0]) + 1,
        winRows: Math.abs(row - observer[1]) + 1,
      };
      await pinAlong(observer, [col, row], box);
      const [pair, out] = [params + 1024, params + 2048];
      writeRecord(memory.value, pair, LOS_PAIR, {
        ax: observer[0],
        ay: observer[1],
        bx: col,
        by: row,
        eyeAMm: EYE_MM,
        tgtBMm: 0,
        eyeBMm: -1,
        tgtAMm: 0,
      });
      run('losBatch', LOS_PARAMS, {
        pairs: pair,
        count: 1,
        out,
        outBytes: 2 * LOS_OUT.BYTES,
        margins,
        cols: frame.cols,
        rows: frame.rows,
        cellMm: 1000,
        flags: 1,
        ...pagesOf(1, 0, 0),
      });
      release();
      const [, exact = 0, , flags = 0] = u32At(memory.value, out, 4);
      const isUnknown = (flags & 4) !== 0;
      if (isUnknown || required === -32_768) continue;
      TARGETS_MM.forEach((mm, target) => {
        const counts = found.bands[number]?.[target];
        if (counts === undefined) return;
        const [isShown, isSeen] = [mm >= 10 * required, mm >= (exact | 0)];
        counts[0] += 1;
        if (isShown && !isSeen) counts[1] += 1;
        if (!isShown && isSeen) counts[2] += 1;
      });
    }
  }
}

/** Pins the tiles of the box that lie within a cell of the line. */
async function pinAlong(
  a: readonly [number, number],
  b: readonly [number, number],
  box: Box,
): Promise<void> {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const n = Math.max(Math.abs(dx), Math.abs(dy));
  const tiles = new Set<string>();
  for (let k = 0; k <= n; k += 1) {
    const [x, y] = [a[0] + (dx * k) / n, a[1] + (dy * k) / n];
    for (const col of [Math.floor(x), Math.ceil(x)]) {
      for (const row of [Math.floor(y), Math.ceil(y)])
        tiles.add(`${String(col >> 9)},${String(row >> 9)}`);
    }
  }
  for (const tile of tiles) {
    const [col = 0, row = 0] = tile.split(',').map(Number);
    await pin(
      { ...box, winCol: col * TILE, winRow: row * TILE, winCols: 1, winRows: 1 },
      planesOf(1, 0),
    );
  }
}

for (const file of files) file.close();
parentPort?.postMessage(found);
