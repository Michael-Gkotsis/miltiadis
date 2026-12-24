import { LOS_OUT, LOS_PAIR, LOS_PARAMS, WORKER_CONTEXT } from '@miltiadis/domain/layout';
import { seededInts } from '@miltiadis/domain/testing';
import { expect, inject, test } from 'vitest';
import { createTerrainMemory } from '../../memory/create-memory.ts';
import { i32At, scratchOffset, u32At, writeRecord } from '../../memory/views.ts';
import {
  builtKernels,
  putFrame,
  type FramePages,
  type FrameSpec,
  type LayerSpec,
} from '../../testing/index.ts';
import { STATUS } from '../abi.generated.ts';
import { wasmKernelSet, type KernelSet } from '../kernel-set.ts';
import { claimWorkerBlock, instantiateKernels } from '../load.ts';
import { tsKernelSet } from './kernel-set.ts';
import { LOS_FLAG, stepsOf, type LosPair } from './los.ts';

declare module 'vitest' {
  export interface ProvidedContext {
    /** The text of `crates/kernels-check/vectors/los.json`, worked out with exact fractions. */
    katLosText: string;
  }
}

type Eight = readonly [number, number, number, number, number, number, number, number];
type End = readonly number[];
interface Vectors {
  readonly cases: readonly (FrameSpec & {
    readonly name: string;
    readonly cellMm: number;
    readonly curved: boolean;
    readonly stopsEarly: boolean;
    readonly margins: readonly number[];
    readonly pairs: readonly Eight[];
    readonly want: readonly (readonly [End, End | null])[];
    readonly profile: readonly number[] | null;
  })[];
}

interface Rules {
  readonly cellMm: number;
  readonly curved: boolean;
  readonly stopsEarly: boolean;
  readonly margins: readonly number[];
}

const pairOf = (p: Eight): LosPair => ({
  ax: p[0],
  ay: p[1],
  bx: p[2],
  by: p[3],
  eyeAMm: p[4],
  tgtBMm: p[5],
  eyeBMm: p[6],
  tgtAMm: p[7],
});

/** One kernel set with a memory of its own, and calls that read and write plain values. */
function bench(set: KernelSet, memory: ReturnType<typeof memoryOf>, ctx: number) {
  const params = scratchOffset(0);
  const [margins, pairsAt] = [params + 256, params + 512];
  const call = (
    kernel: 'losBatch' | 'losProfile',
    pages: FramePages,
    { cols, rows }: { cols: number; rows: number },
    rules: Rules,
    pairs: readonly LosPair[],
    outBytes: number,
  ): Int32Array => {
    const out = pairsAt + pairs.length * LOS_PAIR.BYTES;
    u32At(memory, margins, 16).set(rules.margins);
    pairs.forEach((pair, i) => {
      writeRecord(memory, pairsAt + i * LOS_PAIR.BYTES, LOS_PAIR, pair);
    });
    writeRecord(memory, params, LOS_PARAMS, {
      ...pages,
      cols,
      rows,
      margins,
      pairs: pairsAt,
      count: pairs.length,
      out,
      outBytes,
      cellMm: rules.cellMm,
      flags: (rules.curved ? 1 : 0) + (rules.stopsEarly ? 2 : 0),
    });
    expect(set[kernel](ctx, params), `${kernel} of ${set.id}`).toBe(STATUS.ok);
    return i32At(memory, out, outBytes / 4).slice();
  };
  return {
    put: (spec: FrameSpec): FramePages => putFrame(memory, spec),
    counters: (): string => u32At(memory, ctx + WORKER_CONTEXT.counters, 48).join(),
    /** Two answers of seven numbers for each pair, in the order of the vectors. */
    sights: (
      pages: FramePages,
      size: { cols: number; rows: number },
      rules: Rules,
      pairs: readonly LosPair[],
    ): number[][] => {
      const words = call('losBatch', pages, size, rules, pairs, 2 * pairs.length * LOS_OUT.BYTES);
      return Array.from({ length: 2 * pairs.length }, (_, i) => {
        const [clear = 0, required = 0, steps = 0, rest = 0] = words.subarray(4 * i, 4 * i + 4);
        const low = steps & 0xffff;
        return [clear, required, low, steps >>> 16, rest & 0xff, (rest >>> 8) & 0xff, rest >>> 16];
      });
    },
    profile: (
      pages: FramePages,
      size: { cols: number; rows: number },
      rules: Rules,
      pair: LosPair,
    ): number[] => [...call('losProfile', pages, size, rules, [pair], 8 * (stepsOf(pair) + 1))],
  };
}

const memoryOf = () => {
  const memory = createTerrainMemory({ poolBlocks: 32, heapPages: 1 });
  if (!memory.ok) throw new Error(memory.error.code);
  return memory.value;
};

async function benches() {
  const [left, right] = [memoryOf(), memoryOf()];
  const module = instantiateKernels(await builtKernels(), left);
  const block = claimWorkerBlock(right);
  if (!module.ok || !block.ok) throw new Error('attach');
  return [
    bench(wasmKernelSet(module.value), left, module.value.ctx),
    bench(tsKernelSet(right), right, block.value.ctx),
  ] as const;
}

const NONE = [0, 0, 0, 0, 0, 0, 0];

test(
  'a sight line and its profile from the kernel and from its twin equal the ones worked out with fractions',
  { tags: ['determinism', 'slow'] },
  async () => {
    const both = await benches();
    const { cases } = JSON.parse(inject('katLosText')) as Vectors;
    for (const vector of cases) {
      const pairs = vector.pairs.map(pairOf);
      for (const kernels of both) {
        const pages = kernels.put(vector);
        const found = kernels.sights(pages, vector, vector, pairs);
        const want = vector.want.flatMap(([fromA, fromB]) => [fromA, fromB ?? NONE]);
        expect.soft(found, vector.name).toEqual(want);
        const [first] = pairs;
        if (vector.profile !== null && first !== undefined) {
          const profile = kernels.profile(pages, vector, vector, first);
          expect.soft(profile, vector.name).toEqual(vector.profile);
        }
      }
      expect(both[1].counters(), vector.name).toBe(both[0].counters());
    }
  },
);

const [COLS, ROWS] = [1100, 700];
const RULES: Rules = {
  cellMm: 1000,
  curved: true,
  stopsEarly: false,
  margins: Array.from({ length: 16 }, (_, rank) => 100 * rank),
};

/** Hills of some 40 m with rough ground on them, in centimetres; the same place, the same height. */
function hills(ints: ReturnType<typeof seededInts>): (col: number, row: number) => number {
  const knots = Array.from({ length: 64 * 64 }, () => ints.below(4000));
  const rough = Array.from({ length: 61 * 67 }, () => ints.below(60));
  const knot = (col: number, row: number): number => knots[(row & 63) * 64 + (col & 63)] ?? 0;
  return (col, row) => {
    const [i, j, x, y] = [col >> 5, row >> 5, col & 31, row & 31];
    const south = knot(i, j) * (32 - x) + knot(i + 1, j) * x;
    const north = knot(i, j + 1) * (32 - x) + knot(i + 1, j + 1) * x;
    return ((south * (32 - y) + north * y) >> 10) + (rough[(row % 67) * 61 + (col % 61)] ?? 0);
  };
}

const layerOf = (
  cols: number,
  rows: number,
  value: (col: number, row: number) => number | null,
): LayerSpec => ({
  cols,
  cells: Array.from({ length: cols * rows }, (_, i) => value(i % cols, (i - (i % cols)) / cols)),
});

test(
  'on 300 random pairs over six tiles the required height is the threshold, both directions agree, a higher eye sees no less, and neither tile edges nor a constant height matter',
  { tags: ['determinism', 'slow'] },
  async () => {
    const [wasm, ts] = await benches();
    const ints = seededInts(0x6c6f_735f);
    const height = hills(ints);
    const things = (col: number, row: number): number =>
      ((col >> 3) * 7 + (row >> 3) * 5) % 23 === 0 ? 20 : 0;
    const size = { cols: COLS, rows: ROWS };
    const spec: FrameSpec = {
      ...size,
      ground: layerOf(COLS, ROWS, height),
      surface: layerOf(COLS, ROWS, things),
      ranks: [2, 5, 0],
    };
    const pairs: LosPair[] = [];
    while (pairs.length < 300) {
      const pair = pairOf([
        ints.below(COLS - 150),
        ints.below(ROWS - 100),
        ints.below(COLS - 150),
        ints.below(ROWS - 100),
        ints.below(20_000),
        ints.below(20_000),
        ints.below(20_000),
        ints.below(20_000),
      ]);
      if (stepsOf(pair) >= 2) pairs.push(pair);
    }
    const pages = wasm.put(spec);
    const twin = ts.put(spec);
    const sights = wasm.sights(pages, size, RULES, pairs);
    expect(ts.sights(twin, size, RULES, pairs)).toEqual(sights);
    const early = { ...RULES, stopsEarly: true };
    const stopped = wasm.sights(pages, size, early, pairs);
    expect(ts.sights(twin, size, early, pairs)).toEqual(stopped);
    expect(ts.counters()).toBe(wasm.counters());

    const isSeen = (sight: End | undefined): boolean =>
      ((sight?.[4] ?? 0) & LOS_FLAG.visible) !== 0;
    const seen = sights.filter(isSeen).length;
    expect(seen, 'seen').toBeGreaterThan(50);
    expect(sights.length - seen, 'hidden').toBeGreaterThan(50);
    // Stopping early saves steps and changes no class.
    const classOf = (sight: End): number =>
      (sight[4] ?? 0) & (LOS_FLAG.visible | LOS_FLAG.marginal);
    expect(stopped.map(classOf)).toEqual(sights.map(classOf));
    expect(stopped.some((sight) => ((sight[4] ?? 0) & LOS_FLAG.stopped) !== 0)).toBe(true);

    // A target of the required height is seen, and one a millimetre lower is not. Below the ground
    // there is no target.
    const required = pairs.map((_, i) => sights[2 * i]?.[1] ?? 0);
    const reachable = pairs.flatMap((pair, i) => {
      const tgtBMm = required[i] ?? 0;
      return tgtBMm >= 1 && tgtBMm <= 1_000_000 ? [{ ...pair, tgtBMm }] : [];
    });
    expect(reachable.length).toBeGreaterThan(100);
    const at = wasm.sights(pages, size, RULES, reachable);
    const lower = reachable.map((pair) => ({ ...pair, tgtBMm: pair.tgtBMm - 1 }));
    const below = wasm.sights(pages, size, RULES, lower);
    expect(reachable.every((_, i) => isSeen(at[2 * i]) && !isSeen(below[2 * i]))).toBe(true);

    // Asked from the other end, the two answers change places.
    const swapped = pairs.map((p) => ({
      ax: p.bx,
      ay: p.by,
      bx: p.ax,
      by: p.ay,
      eyeAMm: p.eyeBMm,
      tgtBMm: p.tgtAMm,
      eyeBMm: p.eyeAMm,
      tgtAMm: p.tgtBMm,
    }));
    const back = wasm.sights(pages, size, RULES, swapped);
    expect(back).toEqual(sights.map((_, i) => sights[i ^ 1]));

    // From a higher eye a lower target is enough.
    const raised = pairs.map((pair) => ({ ...pair, eyeAMm: pair.eyeAMm + 1 + ints.below(5000) }));
    const fromAbove = wasm.sights(pages, size, RULES, raised);
    expect(required.every((mm, i) => (fromAbove[2 * i]?.[1] ?? Infinity) <= mm)).toBe(true);

    // The same hills 137 cells east, 91 north and 500 m higher: other tiles, the same answers.
    const moved: FrameSpec = {
      ...spec,
      ground: layerOf(COLS, ROWS, (col, row) =>
        col < 137 || row < 91 ? null : height(col - 137, row - 91) + 50_000,
      ),
      surface: layerOf(COLS, ROWS, (col, row) =>
        col < 137 || row < 91 ? null : things(col - 137, row - 91),
      ),
    };
    const there = pairs.map((p) => ({
      ...p,
      ax: p.ax + 137,
      bx: p.bx + 137,
      ay: p.ay + 91,
      by: p.by + 91,
    }));
    expect(wasm.sights(wasm.put(moved), size, RULES, there)).toEqual(sights);
  },
);
