import {
  FIXED_BYTES,
  SAMPLE_OUT,
  SAMPLE_PARAMS,
  SIZES,
  SLOPE_PARAMS,
} from '@miltiadis/domain/layout';
import { seededInts } from '@miltiadis/domain/testing';
import { expect, inject, test } from 'vitest';
import { i32At, scratchOffset, u32At, u8At, writeRecord } from '../../memory/views.ts';
import type { CellsSpec, FramePages, FrameSpec } from '../../testing/index.ts';
import { areEqual, POOL_BLOCKS, viewBenches, type ViewBench } from '../../testing/views.ts';
import { STATUS } from '../abi.generated.ts';

declare module 'vitest' {
  export interface ProvidedContext {
    /** The text of `crates/kernels-check/vectors/slope.json`, worked out with whole numbers in Python. */
    katSlopeText: string;
    /** The text of `crates/kernels-check/vectors/sample.json`, worked out with exact fractions. */
    katSampleText: string;
  }
}

type Four = readonly [ground: number, object: number, flags: number, rank: number];
interface Case extends FrameSpec {
  readonly name: string;
  readonly cellMm: number;
}
interface SlopeCase extends Case {
  readonly want: readonly number[];
}
interface SampleCase extends Case {
  readonly points: readonly (readonly [number, number])[];
  readonly want: readonly Four[];
  readonly line: readonly number[] | null;
  readonly count: number;
  readonly wantLine: readonly Four[];
}

const TILE = 512;
const params = scratchOffset(0);

/** The bands of a tile and what the kernel says of them. */
function slopeOf(
  { memory, set, ctx }: ViewBench,
  { groundPage }: FramePages,
  { cols, rows, cellMm }: Pick<Case, 'cols' | 'rows' | 'cellMm'>,
  tileCol = 0,
  tileRow = 0,
): { readonly bands: Uint8Array; readonly result: readonly number[] } {
  const dst = FIXED_BYTES + (POOL_BLOCKS - 1) * SIZES.poolBlockBytes;
  const result = params + 256;
  const call = { groundPage, cols, rows, cellMm, tileCol, tileRow, dst, result };
  writeRecord(memory, params, SLOPE_PARAMS, call);
  expect(set.slope(ctx, params), `slope of ${set.id}`).toBe(STATUS.ok);
  return { bands: u8At(memory, dst, TILE * TILE).slice(), result: [...u32At(memory, result, 3)] };
}

/** The answers at points, or at `count` stations of the line between two. */
function samplesOf(
  { memory, set, ctx }: ViewBench,
  pages: FramePages,
  { cols, rows, cellMm }: Pick<Case, 'cols' | 'rows' | 'cellMm'>,
  points: readonly number[],
  stations?: number,
): Four[] {
  const [at, out] = [params + 256, params + 2048];
  i32At(memory, at, points.length).set(points);
  const count = stations ?? points.length / 2;
  const call = { ...pages, cols, rows, cellMm, points: at, count, out };
  writeRecord(memory, params, SAMPLE_PARAMS, call);
  const kernel = stations === undefined ? 'samplePoints' : 'profile';
  expect(set[kernel](ctx, params), `${kernel} of ${set.id}`).toBe(STATUS.ok);
  const words = i32At(memory, out, (count * SAMPLE_OUT.BYTES) / 4);
  return Array.from({ length: count }, (_, i) => {
    const [ground = 0, object = 0, rest = 0] = words.subarray(3 * i, 3 * i + 3);
    return [ground, object, rest & 0xff, rest >>> 8];
  });
}

test(
  'slope bands and heights at points are those that independent exact arithmetic gives, in both kernel sets',
  { tags: ['determinism'] },
  async () => {
    const slopes = (JSON.parse(inject('katSlopeText')) as { cases: SlopeCase[] }).cases;
    const samples = (JSON.parse(inject('katSampleText')) as { cases: SampleCase[] }).cases;
    expect([slopes.length, samples.length]).toEqual([10, 8]);
    for (const bench of await viewBenches()) {
      for (const each of slopes) {
        const { bands } = slopeOf(bench, bench.put(each), each);
        const inside = each.want.map(
          (_, i) => bands[((i - (i % each.cols)) / each.cols) * TILE + (i % each.cols)],
        );
        expect(inside, `${bench.set.id}: ${each.name}`).toEqual(each.want);
      }
      for (const each of samples) {
        const pages = bench.put(each);
        const found = samplesOf(bench, pages, each, each.points.flat());
        expect(found, `${bench.set.id}: ${each.name}`).toEqual(each.want);
        if (each.line === null) continue;
        const line = samplesOf(bench, pages, each, each.line, each.count);
        expect(line, `${bench.set.id}: ${each.name}`).toEqual(each.wantLine);
      }
    }
  },
);

test(
  'the edges of tiles leave no trace: slopes and heights on four tiles are those of the same ground in one',
  { tags: ['determinism', 'slow'] },
  async () => {
    const [cols, rows, cellMm] = [700, 600, 2000];
    const ints = seededInts(0x7365_616d);
    const known = (): number | null => (ints.below(400) === 0 ? null : 5000 + ints.below(700));
    const ground = { cols, cells: Array.from({ length: cols * rows }, known) };
    const above = { cols, cells: Array.from({ length: cols * rows }, () => ints.below(40)) };
    // The same ground around the corner of the four tiles, as a frame of its own.
    const [west, south, side] = [400, 400, 200];
    const cut = (layer: CellsSpec): CellsSpec => ({
      cols: side,
      cells: Array.from(
        { length: side * side },
        (_, i) => layer.cells[(south + (i - (i % side)) / side) * cols + west + (i % side)] ?? null,
      ),
    });
    const whole = { cols, rows, cellMm, ground, surface: above };
    const part = { cols: side, rows: side, cellMm, ground: cut(ground), surface: cut(above) };
    const places = Array.from({ length: 400 }, () => cellMm + ints.below((side - 2) * cellMm));
    const inWhole = places.map((mm, i) => mm + (i % 2 === 0 ? west : south) * cellMm);

    const [wasm, ts] = await viewBenches();
    const results = [wasm, ts].map((bench) => {
      const pages = bench.put(whole);
      const tiles = [0, 1, 2, 3].map((i) => slopeOf(bench, pages, whole, i % 2, i >> 1));
      const heights = samplesOf(bench, pages, whole, inWhole);
      const line = samplesOf(bench, pages, whole, inWhole.slice(0, 4), 300);
      const counters = bench.counters();
      const own = bench.put(part);
      const { bands } = slopeOf(bench, own, part);
      const differing = Array.from({ length: (side - 2) * (side - 2) }, (_, i) => {
        const [col, row] = [1 + (i % (side - 2)), 1 + (i - (i % (side - 2))) / (side - 2)];
        const [x, y] = [west + col, south + row];
        const tile = tiles[(x >> 9) + 2 * (y >> 9)]?.bands;
        return tile?.[(y % TILE) * TILE + (x % TILE)] === bands[row * TILE + col] ? 0 : 1;
      }).filter((n) => n === 1);
      expect(differing, bench.set.id).toHaveLength(0);
      expect(samplesOf(bench, own, part, places)).toEqual(heights);
      expect(samplesOf(bench, own, part, places.slice(0, 4), 300)).toEqual(line);
      return { tiles, counters };
    });
    const [left, right] = results;
    left?.tiles.forEach(({ bands, result }, i) => {
      expect(areEqual(bands, right?.tiles[i]?.bands ?? [])).toBe(true);
      expect(result).toEqual(right?.tiles[i]?.result);
    });
    expect(left?.counters).toBe(right?.counters);
  },
);
