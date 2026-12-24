import { FIXED_BYTES, PYRAMID_RESULT, UPSAMPLE_PARAMS } from '@miltiadis/domain/layout';
import { seededInts } from '@miltiadis/domain/testing';
import { expect, inject, test } from 'vitest';
import { createSmallestMemory } from '../../memory/create-memory.ts';
import { scratchOffset, u32At, u8At } from '../../memory/views.ts';
import { builtKernels } from '../../testing/index.ts';
import { STATUS } from '../abi.generated.ts';
import { instantiateKernels } from '../load.ts';
import type { TileCells } from './predictor.ts';
import type { ReducedTile } from './pyramid.ts';
import { upsampleTileTs, type UpsamplePlace, type UpsampleSource } from './upsample.ts';

declare module 'vitest' {
  export interface ProvidedContext {
    /** The text of `crates/kernels-check/vectors/upsample.json`, worked out with exact fractions. */
    katUpsampleText: string;
  }
}

interface Cells {
  readonly cells: readonly number[];
}
interface Vectors {
  readonly cases: readonly {
    readonly name: string;
    readonly cellBytes: 1 | 2;
    readonly place: UpsamplePlace;
    readonly sources: readonly (
      | (Cells & { readonly base: number; readonly shift: number })
      | { readonly constant: number }
      | null
    )[];
    readonly want: ReducedTile & Cells;
  }[];
}

const cellsOf = (cellBytes: number, from: readonly number[]): TileCells =>
  cellBytes === 2 ? Uint16Array.from(from) : Uint8Array.from(from);
const empty = (cellBytes: number, cols: number): TileCells =>
  cellBytes === 2 ? new Uint16Array(cols * cols) : new Uint8Array(cols * cols);
const bytesOf = (cells: TileCells): Uint8Array =>
  new Uint8Array(cells.buffer, cells.byteOffset, cells.byteLength);

const FENCE = 0x5a;

/** The kernel, with its sources in the pool and a fence on both sides of the new tile. */
async function kernel() {
  const memory = createSmallestMemory();
  const attached = instantiateKernels(await builtKernels(), memory);
  if (!attached.ok) throw new Error(attached.error.code);
  const { ctx, exports, workerIndex } = attached.value;
  const params = scratchOffset(workerIndex);
  const result = params + 256;
  const slot = (i: number): number => FIXED_BYTES + i * 0x9_0000;
  const upsample = (
    sources: readonly UpsampleSource[],
    place: UpsamplePlace,
    cellBytes: number,
    change: Partial<Record<keyof typeof UPSAMPLE_PARAMS, number>> = {},
  ): { status: number; tile: ReducedTile; bytes: Uint8Array; fenced: boolean } => {
    const size = place.cols * place.cols * cellBytes;
    const dst = slot(4) + 64;
    const fences = [dst - 64, dst + size].map((at) => u8At(memory, at, 64).fill(FENCE));
    const words = u32At(memory, params, UPSAMPLE_PARAMS.BYTES / 4).fill(0);
    const set = (values: Partial<Record<keyof typeof UPSAMPLE_PARAMS, number>>): void => {
      for (const [field, value] of Object.entries(values)) {
        words[UPSAMPLE_PARAMS[field as keyof typeof UPSAMPLE_PARAMS] / 4] = value;
      }
    };
    set({ dst, result, cellBytes, ...place });
    (['sw', 'se', 'nw', 'ne'] as const).forEach((at, i) => {
      const source = sources[i] ?? null;
      if (source === null) set({ [`${at}Shift`]: 255 });
      else if ('constant' in source) set({ [`${at}Base`]: source.constant });
      else {
        u8At(memory, slot(i), size).set(bytesOf(source.cells));
        set({ [`${at}Src`]: slot(i), [`${at}Base`]: source.base, [`${at}Shift`]: source.shift });
      }
    });
    set(change);
    const status = exports.tk_tile_upsample(ctx, params) >>> 0;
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
  return { upsample, slot };
}

test(
  'a tile made from coarser ones by the kernel and by its twin equals the one worked out with fractions',
  { tags: ['hot:formats'] },
  async () => {
    const { upsample } = await kernel();
    const { cases } = JSON.parse(inject('katUpsampleText')) as Vectors;
    for (const { name, cellBytes, place, sources, want } of cases) {
      const { cells, ...facts } = want;
      const from = sources.map((source) =>
        source !== null && 'cells' in source
          ? { ...source, cells: cellsOf(cellBytes, source.cells) }
          : source,
      );
      const wasm = upsample(from, place, cellBytes);
      expect.soft(wasm, name).toMatchObject({ status: STATUS.ok, fenced: true, tile: facts });
      expect.soft(wasm.bytes, name).toEqual(bytesOf(cellsOf(cellBytes, cells)));
      const out = empty(cellBytes, place.cols);
      expect.soft(upsampleTileTs(from, place, out), name).toEqual(facts);
      expect.soft(out, name).toEqual(cellsOf(cellBytes, cells));
    }
  },
);

test(
  'on 100 random places the upsampling kernel and its twin agree, and wrong parameters are refused',
  { tags: ['hot:formats', 'slow'] },
  async () => {
    const { upsample, slot } = await kernel();
    const ints = seededInts(0x7570_7361);
    for (let run = 0; run < 100; run += 1) {
      const cellBytes = run % 4 === 3 ? 1 : 2;
      const cols = run === 0 ? 512 : 1 + ints.below(24);
      const none = cellBytes === 2 ? 0xffff : 0xff;
      const holes = ints.below(3) * 10;
      const most = 1 + ints.below(none);
      const sources = Array.from({ length: 4 }, (): UpsampleSource => {
        const kind = ints.below(8);
        if (kind === 0) return null;
        const base = cellBytes === 2 ? ints.below(1_000_001) - 100_000 : 0;
        if (kind === 1) return { constant: cellBytes === 2 ? base : ints.below(255) };
        const cells = empty(cellBytes, cols);
        for (let i = 0; i < cells.length; i += 1) {
          cells[i] = ints.below(100) < holes ? none : ints.below(most);
        }
        return { cells, base, shift: cellBytes === 2 ? ints.below(5) : 0 };
      });
      const steps = 1 + ints.below(8);
      const place: UpsamplePlace = {
        cols,
        steps,
        col0: ints.below(((2 * cols) << steps) - cols + 1),
        row0: ints.below(((2 * cols) << steps) - cols + 1),
        lastCol: ints.below(2 * cols),
        lastRow: ints.below(2 * cols),
      };
      const out = empty(cellBytes, cols);
      const tile = upsampleTileTs(sources, place, out);
      const wasm = upsample(sources, place, cellBytes);
      const expected = { status: STATUS.ok, fenced: true, tile };
      expect.soft(wasm, `run ${String(run)}`).toMatchObject(expected);
      expect
        .soft(
          bytesOf(out).every((byte, i) => byte === wasm.bytes[i]),
          String(run),
        )
        .toBe(true);
    }

    const source = { cells: new Uint16Array(16), base: 0, shift: 0 };
    const good: UpsamplePlace = { cols: 4, steps: 1, col0: 0, row0: 0, lastCol: 7, lastRow: 7 };
    const status = (change: Parameters<typeof upsample>[3]): number =>
      upsample([source, null, null, null], good, 2, change).status;
    expect(status({})).toBe(STATUS.ok);
    expect.soft(status({ steps: 0 }), 'no step').toBe(STATUS.badParams);
    expect.soft(status({ steps: 9 }), 'too many steps').toBe(STATUS.badParams);
    expect.soft(status({ lastCol: 8 }), 'beyond the sources').toBe(STATUS.badParams);
    expect.soft(status({ row0: 17 }), 'a place beyond them').toBe(STATUS.badParams);
    expect.soft(status({ swShift: 5 }), 'shift').toBe(STATUS.badParams);
    expect.soft(status({ swShift: 255 }), 'cells of a tile without any').toBe(STATUS.badParams);
    expect.soft(status({ seBase: -100_001, seShift: 0 }), 'height').toBe(STATUS.badParams);
    expect.soft(status({ cols: 513 }), 'larger than a slot').toBe(STATUS.countAboveLimit);
    expect.soft(status({ dst: slot(0) + 16 }), 'over a source').toBe(STATUS.range);
  },
);
