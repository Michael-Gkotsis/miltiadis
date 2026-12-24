import { FIXED_BYTES, PYRAMID_PARAMS, PYRAMID_RESULT } from '@miltiadis/domain/layout';
import { seededInts } from '@miltiadis/domain/testing';
import { expect, inject, test } from 'vitest';
import { createSmallestMemory } from '../../memory/create-memory.ts';
import { scratchOffset, u32At, u8At } from '../../memory/views.ts';
import { builtKernels } from '../../testing/index.ts';
import { STATUS } from '../abi.generated.ts';
import { instantiateKernels } from '../load.ts';
import type { TileCells } from './predictor.ts';
import { PYRAMID_RULE, reduceTilesTs, type ChildTile, type ReducedTile } from './pyramid.ts';

declare module 'vitest' {
  export interface ProvidedContext {
    /** The text of `crates/kernels-check/vectors/pyramid.json`, worked out with exact fractions. */
    katPyramidText: string;
  }
}

interface Child {
  readonly cells: readonly number[];
  readonly base: number;
  readonly shift: number;
}
interface Vectors {
  readonly cases: readonly {
    readonly name: string;
    readonly cellBytes: 1 | 2;
    readonly cols: number;
    readonly rule: 'mean' | 'max';
    readonly children: readonly (Child | null)[];
    readonly want: ReducedTile & { readonly cells: readonly number[] };
  }[];
}

const cellsOf = (cellBytes: number, from: readonly number[] | number): TileCells =>
  cellBytes === 2 ? Uint16Array.from(asList(from)) : Uint8Array.from(asList(from));
const asList = (from: readonly number[] | number): readonly number[] =>
  typeof from === 'number' ? Array.from({ length: from }, () => 0) : from;
const bytesOf = (cells: TileCells): Uint8Array =>
  new Uint8Array(cells.buffer, cells.byteOffset, cells.byteLength);

const FENCE = 0x5a;

/** The kernel, with its tiles in the pool and a fence on both sides of the new one. */
async function kernel() {
  const memory = createSmallestMemory();
  const attached = instantiateKernels(await builtKernels(), memory);
  if (!attached.ok) throw new Error(attached.error.code);
  const { ctx, exports, workerIndex } = attached.value;
  const params = scratchOffset(workerIndex);
  const result = params + 256;
  const slot = (i: number): number => FIXED_BYTES + i * 0x9_0000;
  const reduce = (
    children: readonly (ChildTile | null)[],
    cols: number,
    cellBytes: number,
    rule: number,
    change: Partial<Record<keyof typeof PYRAMID_PARAMS, number>> = {},
  ): { status: number; tile: ReducedTile; bytes: Uint8Array; fenced: boolean } => {
    const size = cols * cols * cellBytes;
    const dst = slot(4) + 64;
    const fences = [dst - 64, dst + size].map((at) => u8At(memory, at, 64).fill(FENCE));
    const words = u32At(memory, params, PYRAMID_PARAMS.BYTES / 4).fill(0);
    const set = (field: number, value: number): void => {
      words[field / 4] = value;
    };
    set(PYRAMID_PARAMS.dst, dst);
    set(PYRAMID_PARAMS.result, result);
    set(PYRAMID_PARAMS.cols, cols);
    set(PYRAMID_PARAMS.cellBytes, cellBytes);
    set(PYRAMID_PARAMS.rule, rule);
    children.forEach((child, i) => {
      if (child === null) return;
      u8At(memory, slot(i), size).set(bytesOf(child.cells));
      const at = PYRAMID_PARAMS.swSrc + i * (PYRAMID_PARAMS.seSrc - PYRAMID_PARAMS.swSrc);
      set(at, slot(i));
      set(at + 4, child.base);
      set(at + 8, child.shift);
    });
    for (const [field, value] of Object.entries(change)) {
      set(PYRAMID_PARAMS[field as keyof typeof PYRAMID_PARAMS], value);
    }
    const status = exports.tk_pyramid_reduce(ctx, params) >>> 0;
    const out = u32At(memory, result, PYRAMID_RESULT.BYTES / 4);
    const read = (field: number): number => out[field / 4] ?? 0;
    return {
      status,
      tile: {
        base: read(PYRAMID_RESULT.base) | 0,
        shift: read(PYRAMID_RESULT.shift),
        minQ: read(PYRAMID_RESULT.minQ),
        maxQ: read(PYRAMID_RESULT.maxQ),
        valid: read(PYRAMID_RESULT.valid),
      },
      bytes: u8At(memory, dst, size).slice(),
      fenced: fences.every((fence) => fence.every((byte) => byte === FENCE)),
    };
  };
  return { reduce, slot };
}

test(
  'a tile made from four by the kernel and by its twin equals the one worked out with fractions',
  { tags: ['hot:formats'] },
  async () => {
    const { reduce } = await kernel();
    const { cases } = JSON.parse(inject('katPyramidText')) as Vectors;
    for (const { name, cellBytes, cols, rule, children, want } of cases) {
      const { cells, ...facts } = want;
      const from = children.map((child) =>
        child === null ? null : { ...child, cells: cellsOf(cellBytes, child.cells) },
      );
      const wasm = reduce(from, cols, cellBytes, PYRAMID_RULE[rule]);
      const expected = { status: STATUS.ok, fenced: true, tile: facts };
      expect.soft(wasm, name).toMatchObject(expected);
      expect.soft(wasm.bytes, name).toEqual(bytesOf(cellsOf(cellBytes, cells)));
      const out = cellsOf(cellBytes, cols * cols);
      expect.soft(reduceTilesTs(from, cols, PYRAMID_RULE[rule], out), name).toEqual(facts);
      expect.soft(out, name).toEqual(cellsOf(cellBytes, cells));
    }
  },
);

test(
  'on 100 random sets of tiles the kernel and its twin agree, and contradicting parameters are refused',
  { tags: ['hot:formats', 'slow'] },
  async () => {
    const { reduce, slot } = await kernel();
    const ints = seededInts(0x7079_7261);
    for (let run = 0; run < 100; run += 1) {
      const cellBytes = run % 4 === 3 ? 1 : 2;
      const cols = run === 0 ? 512 : 2 * (1 + ints.below(20));
      const none = cellBytes === 2 ? 0xffff : 0xff;
      const holes = ints.below(3) * 40;
      const most = 1 + ints.below(none);
      const children = Array.from({ length: 4 }, (): ChildTile | null => {
        if (ints.below(8) === 0) return null;
        const cells = cellsOf(cellBytes, cols * cols);
        for (let i = 0; i < cells.length; i += 1) {
          cells[i] = ints.below(100) < holes ? none : ints.below(most);
        }
        const isHeight = cellBytes === 2;
        const base = isHeight ? ints.below(1_000_001) - 100_000 : 0;
        return { cells, base, shift: isHeight ? ints.below(5) : 0 };
      });
      const rule = cellBytes === 1 ? PYRAMID_RULE.max : ints.below(2);
      const out = cellsOf(cellBytes, cols * cols);
      const tile = reduceTilesTs(children, cols, rule, out);
      const wasm = reduce(children, cols, cellBytes, rule);
      const expected = { status: STATUS.ok, fenced: true, tile };
      expect.soft(wasm, `run ${String(run)}`).toMatchObject(expected);
      expect.soft(wasm.bytes, `run ${String(run)}`).toEqual(bytesOf(out));
    }

    const child = { cells: new Uint16Array(16), base: 0, shift: 0 };
    const status = (change: Parameters<typeof reduce>[4]): number =>
      reduce([child, null, null, null], 4, 2, PYRAMID_RULE.mean, change).status;
    expect(status({})).toBe(STATUS.ok);
    expect.soft(status({ cols: 5 }), 'odd').toBe(STATUS.badParams);
    expect.soft(status({ rule: 2 }), 'no such rule').toBe(STATUS.badParams);
    expect.soft(status({ cellBytes: 1 }), 'mean of bytes').toBe(STATUS.badParams);
    expect.soft(status({ swShift: 5 }), 'shift').toBe(STATUS.badParams);
    expect.soft(status({ swBase: 900_001 }), 'base').toBe(STATUS.badParams);
    expect.soft(status({ cols: 514 }), 'larger than a slot').toBe(STATUS.countAboveLimit);
    expect.soft(status({ dst: slot(0) + 16 }), 'over a child').toBe(STATUS.range);
    expect.soft(status({ neSrc: 8 }), 'below the floor').toBe(STATUS.range);
  },
);
