import { abs, floor } from '@miltiadis/domain';
import { isqrt53 } from '@miltiadis/domain/det-math';
import { COUNTERS, FIXED_BYTES, SIZES, VIEWSHED_PARAMS } from '@miltiadis/domain/layout';
import { seededInts } from '@miltiadis/domain/testing';
import { expect, inject, test } from 'vitest';
import { createTerrainMemory } from '../../memory/create-memory.ts';
import { i32At, scratchOffset, u32At, u8At, writeRecord } from '../../memory/views.ts';
import {
  builtKernels,
  putFrame,
  type FramePages,
  type FrameSpec,
  type LayerSpec,
} from '../../testing/index.ts';
import { sharedTables } from '../../cache/page-table.ts';
import { STATUS } from '../abi.generated.ts';
import { wasmKernelSet, type KernelSet } from '../kernel-set.ts';
import { claimWorkerBlock, instantiateKernels } from '../load.ts';
import { tsKernelSet } from './kernel-set.ts';
import { REQUIRED_CM } from './viewshed-r2.ts';

declare module 'vitest' {
  export interface ProvidedContext {
    /** The text of `crates/kernels-check/vectors/viewshed-r2.json`, worked out with exact fractions. */
    katViewshedR2Text: string;
  }
}

type Two = readonly [number, number];
interface Asked {
  readonly observer: Two;
  readonly radius: number;
  readonly eyeMm: number;
  readonly cellMm?: number;
  readonly curved?: boolean;
  readonly inner?: number;
  readonly limits?: readonly [Two, Two] | null;
  readonly sectors?: number;
}
interface Vectors {
  readonly cases: readonly (FrameSpec &
    Required<Asked> & {
      readonly name: string;
      readonly mean: LayerSpec | null;
      readonly window: readonly [number, number, number, number];
      readonly want: {
        readonly blocking: readonly number[];
        readonly under: readonly number[];
        readonly texels: readonly number[];
        readonly cells: number;
      };
    })[];
}
type Size = Pick<FrameSpec, 'cols' | 'rows'>;

const POOL_BLOCKS = 32;
/** Room for the window of a radius of 800 cells. */
const HEAP_PAGES = 400;

const memoryOf = () => {
  const memory = createTerrainMemory({ poolBlocks: POOL_BLOCKS, heapPages: HEAP_PAGES });
  if (!memory.ok) throw new Error(memory.error.code);
  return memory.value;
};

/** One kernel set with a memory of its own, and viewsheds as plain values. */
function bench(
  set: KernelSet,
  memory: ReturnType<typeof memoryOf>,
  ctx: number,
  slots: Uint32Array,
) {
  const params = scratchOffset(0);
  const view = (pages: FramePages, { cols, rows }: Size, asked: Asked, meanPage?: number) => {
    const { observer, radius, limits = null, sectors = 4 } = asked;
    const [obsCol, obsRow] = observer;
    const [winCol, winRow] = [obsCol - radius, obsRow - radius].map((at) => (at < 0 ? 0 : at));
    const span = (at: number, first = 0, all = 0): number =>
      (at + radius + 1 < all ? at + radius + 1 : all) - first;
    const [winCols, winRows] = [span(obsCol, winCol, cols), span(obsRow, winRow, rows)];
    const cells = winCols * winRows;
    const blk = FIXED_BYTES + POOL_BLOCKS * SIZES.poolBlockBytes;
    const [out, ranks] = [blk + 4 * cells, blk + 8 * cells];
    const obj = ranks + 64;
    const flags =
      (asked.curved === true ? 1 : 0) + (limits ? 2 : 0) + (meanPage === undefined ? 0 : 4);
    const call = {
      ...pages,
      meanPage: meanPage ?? 0,
      ...{ cols, rows, flags, obsCol, obsRow, blk, obj, ranks, out },
      ...{ winCol: winCol ?? 0, winRow: winRow ?? 0, winCols, winRows },
      cellMm: asked.cellMm ?? 1000,
      eyeMm: asked.eyeMm,
      radiusCells: radius,
      innerRadiusCells: asked.inner ?? 0,
      limLx: limits?.[0][0] ?? 0,
      limLy: limits?.[0][1] ?? 0,
      limRx: limits?.[1][0] ?? 0,
      limRy: limits?.[1][1] ?? 0,
      sectorsPerOctant: sectors,
    };
    const run = (kernel: 'windowBuild' | 'viewshedR2', chunks: readonly Two[]): void => {
      for (const [first, end] of chunks) {
        writeRecord(memory, params, VIEWSHED_PARAMS, { ...call, first, end });
        expect(set[kernel](ctx, params), `${kernel} of ${set.id}`).toBe(STATUS.ok);
      }
    };
    // Chunks from the last to the first: their order must not matter.
    const half = winRows >> 1;
    run('windowBuild', [
      [half, winRows],
      [0, half],
    ]);
    run('viewshedR2', [
      [3 * sectors, 8 * sectors],
      [0, 3 * sectors],
    ]);
    const under = meanPage === undefined ? u8At(memory, obj, cells) : i32At(memory, obj, cells);
    return {
      winCols,
      cells,
      blocking: i32At(memory, blk, cells),
      under,
      out: u32At(memory, out, cells),
    };
  };
  return {
    memory,
    view,
    put: (spec: FrameSpec): FramePages => putFrame(memory, spec),
    counters: (): string => slots.join(),
    /** What `run` adds to a counter. */
    counted: (slot: number, run: () => void): number => {
      const before = slots[slot] ?? 0;
      run();
      return (slots[slot] ?? 0) - before;
    },
  };
}

async function benches() {
  const [left, right] = [memoryOf(), memoryOf()];
  const module = instantiateKernels(await builtKernels(), left);
  const block = claimWorkerBlock(right);
  if (!module.ok || !block.ok) throw new Error('attach');
  return [
    bench(wasmKernelSet(module.value), left, module.value.ctx, module.value.counters),
    bench(tsKernelSet(right), right, block.value.ctx, block.value.counters),
  ] as const;
}

const requiredOf = (texel: number): number => (texel << 16) >> 16;
/** Compares long lists without the cost of a message for each value. */
const areEqual = (a: ArrayLike<number>, b: ArrayLike<number>): boolean => {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
  return true;
};
const flat = (
  cols: number,
  rows: number,
  ...spots: [number, number, number, number, number][]
): FrameSpec => ({
  cols,
  rows,
  ground: { fill: 5000, spots },
});

test(
  'a window and its viewshed from the kernels and from their twins equal the ones worked out with fractions, however they are cut',
  { tags: ['determinism', 'slow'] },
  async () => {
    const both = await benches();
    const { cases } = JSON.parse(inject('katViewshedR2Text')) as Vectors;
    for (const vector of cases) {
      const { want, mean } = vector;
      for (const kernels of both) {
        const pages = kernels.put(vector);
        // The mean heights lie in the pages of the canopy, which these cases do not have.
        let meanPage: number | undefined;
        if (mean !== null) {
          const asCells = 'cells' in mean ? mean.cells : [];
          const { base, shift, sourceRank, pageWords } = sharedTables(kernels.memory);
          meanPage = 5 * SIZES.tilesPerPlane;
          const block = POOL_BLOCKS - 1;
          const cells = i32At(
            kernels.memory,
            FIXED_BYTES + block * SIZES.poolBlockBytes,
            128 * 1024,
          );
          const words = new Uint16Array(cells.buffer, cells.byteOffset, 512 * 512).fill(0xffff);
          asCells.forEach((cm, i) => {
            const col = i % vector.cols;
            words[((i - col) / vector.cols) * 512 + col] = (cm ?? 0) + 1000;
          });
          base[meanPage] = -1000;
          shift[meanPage] = 0;
          sourceRank[meanPage] = 0;
          pageWords[meanPage] = 0x8000_0000 + 2 * block;
        }
        for (const sectors of [1, 5]) {
          const before = kernels.counters();
          const cells = kernels.counted(COUNTERS.r2Cells, () => {
            const found = kernels.view(pages, vector, { ...vector, sectors }, meanPage);
            expect.soft([...found.blocking], vector.name).toEqual(want.blocking);
            expect.soft([...found.under], vector.name).toEqual(want.under);
            expect.soft([...found.out], vector.name).toEqual(want.texels);
          });
          expect(cells, vector.name).toBe(want.cells);
          expect(kernels.counters()).not.toBe(before);
        }
      }
      expect(both[1].counters(), vector.name).toBe(both[0].counters());
    }
  },
);

test(
  'at a radius of 800 cells a plane, a wall and a cone give the heights that geometry gives, with the known counts, and at 64 radii each cell of the circle is written once',
  { tags: ['determinism', 'slow'] },
  async () => {
    const [wasm] = await benches();
    const R = 800;
    const size = { cols: 2 * R + 1, rows: 2 * R + 1 };
    const asked: Asked = { observer: [R, R], radius: R, eyeMm: 2000 };
    const samples = wasm.counted(COUNTERS.r2Samples, () => {
      const cells = wasm.counted(COUNTERS.r2Cells, () => {
        const { out } = wasm.view(wasm.put(flat(size.cols, size.rows)), size, asked);
        let [seen, notComputed] = [0, 0];
        for (const texel of out) {
          if (requiredOf(texel) === REQUIRED_CM.notComputed) notComputed += 1;
          else if (requiredOf(texel) <= 0) seen += 1;
        }
        expect([seen, notComputed]).toEqual([2_010_573, 552_628]);
      });
      expect(cells).toBe(2_010_573);
    });
    expect(samples).toBe(4_510_476);

    // A wall 10 m high, 100 cells east of eyes at 2 m: beyond it 2 m + 8 m x / 100.
    const wall = flat(size.cols, size.rows, [R + 100, 0, R + 100, 2 * R, 6000]);
    const behind = wasm.view(wasm.put(wall), size, asked).out;
    let checked = 0;
    let isRight = true;
    for (let y = 0; y <= R; y += 1) {
      for (let x = 101; x <= R; x += 1) {
        if (y >= x || x * x + y * y > R * R) continue;
        const texel = behind[(R + y) * size.cols + R + x] ?? 0;
        isRight &&= requiredOf(texel) === 200 + 8 * x;
        checked += 1;
      }
    }
    expect([checked, isRight]).toEqual([246_389, true]);

    // From 2 m above the top of a cone every flank is seen. A ray passes up to half a cell beside a cell,
    // which on a slope of 1 in 10 is 3.5 cm, and heights are whole centimetres.
    const cone: FrameSpec = {
      ...size,
      ground: {
        cols: size.cols,
        cells: Array.from({ length: size.cols * size.rows }, (_, i) => {
          const x = (i % size.cols) - R;
          const y = (i - (i % size.cols)) / size.cols - R;
          return 40_000 - isqrt53(100 * (x * x + y * y));
        }),
      },
    };
    const { out } = wasm.view(wasm.put(cone), size, asked);
    let highest = -Infinity;
    for (const texel of out) {
      const cm = requiredOf(texel);
      if (cm !== REQUIRED_CM.notComputed && cm > highest) highest = cm;
    }
    expect(highest).toBeLessThanOrEqual(4);

    const small = { cols: 129, rows: 129 };
    const pages = wasm.put(flat(small.cols, small.rows));
    for (let radius = 1; radius <= 64; radius += 1) {
      let written = 0;
      let inside = 0;
      const counted = wasm.counted(COUNTERS.r2Cells, () => {
        const found = wasm.view(pages, small, { observer: [64, 64], radius, eyeMm: 0 });
        found.out.forEach((texel, i) => {
          const [x, y] = [(i % found.winCols) - radius, floor(i / found.winCols) - radius];
          const isIn = x * x + y * y <= radius * radius;
          if (isIn) inside += 1;
          if (isIn && requiredOf(texel) !== REQUIRED_CM.notComputed) written += 1;
        });
      });
      // As many writes as cells, and none left out: each once.
      expect([written, counted], `radius ${String(radius)}`).toEqual([inside, inside]);
    }
  },
);

test(
  'over rough hills the twins agree, turning and mirroring the land turns the view, a higher eye needs no higher target, limits only leave cells out, and neither tile edges nor ranks of other tiles matter',
  { tags: ['determinism', 'slow'] },
  async () => {
    const [wasm, ts] = await benches();
    const ints = seededInts(0x7632_7232);
    const R = 90;
    const side = 2 * R + 1;
    const size = { cols: side, rows: side };
    const heights = Array.from({ length: side * side }, (_, i) => {
      const [x, y] = [i % side, (i - (i % side)) / side];
      const slope = abs(((x + 2 * y) % 120) - 60) * 35 + abs(((3 * x - y + 400) % 90) - 45) * 25;
      return slope + ints.below(80);
    });
    const spec = (at: (x: number, y: number) => number): FrameSpec => ({
      ...size,
      ground: {
        cols: side,
        cells: heights.map((_, i) => heights[at(i % side, (i - (i % side)) / side)] ?? 0),
      },
    });
    const straight = (x: number, y: number): number => y * side + x;
    const asked: Asked = { observer: [R, R], radius: R, eyeMm: 1700, curved: true, cellMm: 10_000 };
    const pages = wasm.put(spec(straight));
    const found = wasm.view(pages, size, asked).out.slice();
    expect(areEqual(ts.view(ts.put(spec(straight)), size, asked).out, found)).toBe(true);
    expect(ts.counters()).toBe(wasm.counters());
    const isHidden = (texel: number): boolean => requiredOf(texel) > 200;
    expect(found.filter(isHidden).length).toBeGreaterThan(5000);

    const higher = wasm.view(pages, size, { ...asked, eyeMm: 4000 }).out;
    expect(higher.every((texel, i) => requiredOf(texel) <= requiredOf(found[i] ?? 0))).toBe(true);

    const limits = [
      [500, 866],
      [866, -500],
    ] as const;
    const part = wasm.view(pages, size, { ...asked, limits }).out;
    const kept = part.filter((texel) => requiredOf(texel) !== REQUIRED_CM.notComputed).length;
    // A quarter of the circle, from 30 to 120 degrees: a sixteenth of pi of the square window.
    expect(abs(kept / found.length - 0.1963)).toBeLessThan(0.01);
    const isKept = (texel: number, i: number): boolean =>
      requiredOf(texel) === REQUIRED_CM.notComputed || texel === found[i];
    expect(part.every(isKept)).toBe(true);

    const last = side - 1;
    const turns: ((x: number, y: number) => number)[] = [
      (x, y) => straight(y, last - x),
      (x, y) => straight(last - x, last - y),
      (x, y) => straight(last - x, y),
      (x, y) => straight(y, x),
    ];
    for (const turn of turns) {
      const { out } = wasm.view(wasm.put(spec(turn)), size, asked);
      expect(
        out.every((texel, i) => texel === found[turn(i % side, (i - (i % side)) / side)]),
      ).toBe(true);
    }

    // The same hills across the corner of four tiles, one of them from a worse source.
    const [east, north] = [440, 455];
    const wide = { cols: east + side, rows: north + side };
    const moved: FrameSpec = {
      ...wide,
      ground: {
        cols: wide.cols,
        cells: Array.from({ length: wide.cols * wide.rows }, (_, i) => {
          const [x, y] = [(i % wide.cols) - east, (i - (i % wide.cols)) / wide.cols - north];
          return x < 0 || y < 0 ? null : (heights[straight(x, y)] ?? 0);
        }),
      },
    };
    const there = { ...asked, observer: [R + east, R + north] as const };
    const seen = [wasm, ts].map((kernels) => {
      const at = kernels.put(moved);
      sharedTables(kernels.memory).sourceRank[at.groundPage + 3] = 6;
      return kernels.view(at, wide, there).out;
    });
    const [here = new Uint32Array(), twin = []] = seen;
    expect(areEqual(here, twin)).toBe(true);
    expect(here.every((texel, i) => (texel & 0xff_ffff) === ((found[i] ?? 0) & 0xff_ffff))).toBe(
      true,
    );
    // The observer stands in the fourth tile, so every cell with an answer names its source.
    expect(here.every((texel) => (texel & 0xffff) === 0x7fff || texel >>> 24 === 6)).toBe(true);
  },
);
