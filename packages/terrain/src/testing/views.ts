/**
 * Viewsheds as plain values, for the tests of both kernel sets.
 *
 * @remarks
 * Owns: `viewBenches`; reading texels; even ground.
 * Does not own: the terrain in the memory (`frame.ts`).
 * Runs in: Vitest workers only; never imported by product code.
 */
import { CLASSIFY_PARAMS, FIXED_BYTES, SIZES, VIEWSHED_PARAMS } from '@miltiadis/domain/layout';
import { expect } from 'vitest';
import { STATUS } from '../kernels/abi.generated.ts';
import { wasmKernelSet, type KernelSet } from '../kernels/kernel-set.ts';
import { claimWorkerBlock, instantiateKernels } from '../kernels/load.ts';
import { NO_TARGET } from '../kernels/regions.ts';
import type { WasmMemory } from '../kernels/wasm-types.ts';
import { tsKernelSet } from '../kernels/ts/kernel-set.ts';
import { createTerrainMemory } from '../memory/create-memory.ts';
import { i32At, scratchOffset, u32At, u8At, writeRecord } from '../memory/views.ts';
import { putFrame, type FramePages, type FrameSpec } from './frame.ts';
import { builtKernels } from './index.ts';

/** Two numbers, such as a cell. */
export type Two = readonly [number, number];
/** A viewshed that is asked for. */
export interface Asked {
  readonly observer: Two;
  readonly radius: number;
  readonly eyeMm: number;
  readonly cellMm?: number;
  readonly curved?: boolean;
  readonly inner?: number;
  readonly limits?: readonly [Two, Two] | null;
  readonly sectors?: number;
  /** Answers by sight lines instead of rays; `targetMm` then gives the cells their classes. */
  readonly bySights?: boolean;
  readonly targetMm?: number | null;
  readonly margins?: readonly number[];
}
type Size = Pick<FrameSpec, 'cols' | 'rows'>;

/** Blocks of the pool of a bench. */
export const POOL_BLOCKS = 32;
/** Room for the window of a radius of 800 cells. */
const HEAP_PAGES = 400;

const memoryOf = () => {
  const memory = createTerrainMemory({ poolBlocks: POOL_BLOCKS, heapPages: HEAP_PAGES });
  if (!memory.ok) throw new Error(memory.error.code);
  return memory.value;
};

/** What a viewshed gives, as views on the memory. */
export interface FoundView {
  readonly winCols: number;
  readonly cells: number;
  readonly blocking: Int32Array;
  readonly under: Uint8Array | Int32Array;
  readonly out: Uint32Array;
}

/** The classes of the texels of a viewshed, and the cells of each. */
export interface FoundClasses {
  readonly classes: Uint8Array;
  readonly tally: Readonly<
    Record<'seen' | 'marginal' | 'hidden' | 'unknown' | 'notComputed', number>
  >;
}

/** A kernel set to work with. */
export interface ViewBench {
  readonly memory: WasmMemory;
  readonly set: KernelSet;
  readonly ctx: number;
  put(spec: FrameSpec): FramePages;
  view(pages: FramePages, size: Size, asked: Asked, meanPage?: number): FoundView;
  classify(texels: Uint32Array, targetMm: number, margins: readonly number[]): FoundClasses;
  counters(): string;
  /** What `run` adds to a counter. */
  counted(slot: number, run: () => void): number;
}

/** One kernel set with a memory of its own, and viewsheds as plain values. */
function bench(
  set: KernelSet,
  memory: ReturnType<typeof memoryOf>,
  ctx: number,
  slots: Uint32Array,
): ViewBench {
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
      cols,
      rows,
      flags,
      obsCol,
      obsRow,
      blk,
      obj,
      ranks,
      out,
      winCol: winCol ?? 0,
      winRow: winRow ?? 0,
      winCols,
      winRows,
      cellMm: asked.cellMm ?? 1000,
      eyeMm: asked.eyeMm,
      radiusCells: radius,
      innerRadiusCells: asked.inner ?? 0,
      limLx: limits?.[0][0] ?? 0,
      limLy: limits?.[0][1] ?? 0,
      limRx: limits?.[1][0] ?? 0,
      limRy: limits?.[1][1] ?? 0,
      sectorsPerOctant: sectors,
      targetMm: asked.targetMm ?? NO_TARGET,
      margins: params + 512,
    };
    u32At(memory, params + 512, 16).set(asked.margins ?? []);
    const run = (
      kernel: 'windowBuild' | 'viewshedR2' | 'viewshedR3',
      chunks: readonly Two[],
    ): void => {
      for (const [first, end] of chunks) {
        // The sight lines add the curvature themselves, so their window has none.
        const isFlat = asked.bySights === true && kernel === 'windowBuild';
        const own = isFlat ? { flags: flags - (flags & 1) } : {};
        writeRecord(memory, params, VIEWSHED_PARAMS, { ...call, ...own, first, end });
        expect(set[kernel](ctx, params), `${kernel} of ${set.id}`).toBe(STATUS.ok);
      }
    };
    // Chunks from the last to the first: their order must not matter.
    const half = winRows >> 1;
    run('windowBuild', [
      [half, winRows],
      [0, half],
    ]);
    if (asked.bySights === true) {
      run('viewshedR3', [
        [half, winRows],
        [0, half],
      ]);
    } else {
      run('viewshedR2', [
        [3 * sectors, 8 * sectors],
        [0, 3 * sectors],
      ]);
    }
    const under = meanPage === undefined ? u8At(memory, obj, cells) : i32At(memory, obj, cells);
    return {
      winCols,
      cells,
      blocking: i32At(memory, blk, cells),
      under,
      out: u32At(memory, out, cells),
    };
  };
  /** The classes of the texels of the last viewshed for a target, and the cells of each. */
  const classify = (texels: Uint32Array, targetMm: number, margins: readonly number[]) => {
    const [result, marginsAt] = [params + 256, params + 512];
    const out = texels.byteOffset + texels.byteLength + 64 + texels.length;
    u32At(memory, marginsAt, 16).set(margins);
    writeRecord(memory, params, CLASSIFY_PARAMS, {
      texels: texels.byteOffset,
      count: texels.length,
      out,
      result,
      targetMm,
      margins: marginsAt,
    });
    expect(set.classify(ctx, params), `classify of ${set.id}`).toBe(STATUS.ok);
    const [seen = 0, marginal = 0, hidden = 0, unknown = 0, notComputed = 0] = u32At(
      memory,
      result,
      5,
    );
    return {
      classes: u8At(memory, out, texels.length),
      tally: { seen, marginal, hidden, unknown, notComputed },
    };
  };
  return {
    memory,
    set,
    ctx,
    view,
    classify,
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

/** The module and its twin, each with a memory of its own. */
export async function viewBenches(): Promise<readonly [wasm: ViewBench, ts: ViewBench]> {
  const [left, right] = [memoryOf(), memoryOf()];
  const module = instantiateKernels(await builtKernels(), left);
  const block = claimWorkerBlock(right);
  if (!module.ok || !block.ok) throw new Error('attach');
  return [
    bench(wasmKernelSet(module.value), left, module.value.ctx, module.value.counters),
    bench(tsKernelSet(right), right, block.value.ctx, block.value.counters),
  ] as const;
}

/** The required height of a texel, in centimetres. */
export const requiredOf = (texel: number): number => (texel << 16) >> 16;
/** Compares long lists without the cost of a message for each value. */
export const areEqual = (a: ArrayLike<number>, b: ArrayLike<number>): boolean => {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
  return true;
};
/** Even ground at 50 m with other heights in rectangles, in centimetres. */
export const flat = (
  cols: number,
  rows: number,
  ...spots: [number, number, number, number, number][]
): FrameSpec => ({
  cols,
  rows,
  ground: { fill: 5000, spots },
});
