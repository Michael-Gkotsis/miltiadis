import { abs, max } from '@miltiadis/domain';
import { COUNTERS, LOS_OUT, LOS_PAIR, LOS_PARAMS } from '@miltiadis/domain/layout';
import { seededInts } from '@miltiadis/domain/testing';
import { expect, inject, test } from 'vitest';
import { sharedTables } from '../../cache/page-table.ts';
import { scratchOffset, u32At, writeRecord } from '../../memory/views.ts';
import type { FrameSpec } from '../../testing/index.ts';
import { areEqual, flat, requiredOf, viewBenches, type Asked } from '../../testing/views.ts';
import { CLEARANCE_CLASS, classOfSight } from './classify.ts';
import { REQUIRED_CM } from './viewshed-r2.ts';

declare module 'vitest' {
  export interface ProvidedContext {
    /** The text of `crates/kernels-check/vectors/viewshed-r3.json`, worked out with exact fractions. */
    katViewshedR3Text: string;
  }
}

interface Vectors {
  readonly cases: readonly (FrameSpec &
    Required<Asked> & {
      readonly name: string;
      readonly want: {
        readonly texels: readonly number[];
        readonly rays: number;
        readonly steps: number;
      };
      readonly classes: readonly { readonly targetMm: number; readonly want: readonly number[] }[];
    })[];
}

test(
  'a viewshed by sight lines and its classes, from the kernels and from their twins, equal the ones worked out with fractions',
  { tags: ['determinism'] },
  async () => {
    const both = await viewBenches();
    const { cases } = JSON.parse(inject('katViewshedR3Text')) as Vectors;
    for (const vector of cases) {
      const { name, want, classes, margins } = vector;
      for (const kernels of both) {
        const pages = kernels.put(vector);
        const rays = kernels.counted(COUNTERS.r3Rays, () => {
          const steps = kernels.counted(COUNTERS.r3Steps, () => {
            const { out } = kernels.view(pages, vector, { ...vector, bySights: true });
            expect([...out], name).toEqual(want.texels);
            for (const { targetMm, want: expected } of classes) {
              const found = kernels.classify(out, targetMm, margins);
              expect([...found.classes], name).toEqual(expected);
              const of = (...some: number[]): number =>
                expected.filter((n) => some.includes(n)).length;
              expect(found.tally, name).toEqual({
                seen: of(CLEARANCE_CLASS.seen),
                marginal: of(CLEARANCE_CLASS.marginalSeen, CLEARANCE_CLASS.marginalHidden),
                hidden: of(CLEARANCE_CLASS.hidden),
                unknown: of(CLEARANCE_CLASS.unknown),
                notComputed: of(CLEARANCE_CLASS.notComputed),
              });
            }
          });
          expect(steps, name).toBe(want.steps);
        });
        expect(rays, name).toBe(want.rays);
      }
    }
  },
);

test(
  'over hills on four tiles each cell of the viewshed by sight lines says what the sight line to it says, and its class is the one read off its texel wherever the gap is not close to the margin; a plane is seen whole',
  { tags: ['determinism', 'slow'] },
  async () => {
    const both = await viewBenches();
    const [wasm] = both;
    const ints = seededInts(0x7633_7633);
    const R = 40;
    const size = { cols: 560, rows: 550 };
    const hills: FrameSpec = {
      ...size,
      ground: {
        cols: size.cols,
        cells: Array.from({ length: size.cols * size.rows }, (_, i) => {
          const [x, y] = [i % size.cols, (i - (i % size.cols)) / size.cols];
          if (ints.below(3000) === 0) return null;
          return abs(((x + 2 * y) % 60) - 30) * 60 + ints.below(120);
        }),
      },
    };
    const margins = Array.from({ length: 16 }, (_, rank) => 100 + 150 * rank);
    const asked: Asked = {
      observer: [508, 515],
      radius: R,
      eyeMm: 1700,
      cellMm: 20_000,
      curved: true,
      bySights: true,
      targetMm: 1800,
      margins,
    };
    const found = both.map((kernels) => {
      const pages = kernels.put(hills);
      const { sourceRank } = sharedTables(kernels.memory);
      [1, 4, 2, 7].forEach((rank, tile) => (sourceRank[pages.groundPage + tile] = rank));
      return { pages, ...kernels.view(pages, size, asked) };
    });
    const [mine, its] = found;
    if (mine === undefined || its === undefined) throw new Error('two sets');
    expect(areEqual(mine.out, its.out)).toBe(true);

    const { memory, set, ctx } = wasm;
    const texels = mine.out.slice();
    const { classes } = wasm.classify(mine.out, 1800, margins);
    const read = classes.slice();
    const params = scratchOffset(0);
    const [pairs, out, marginsAt] = [params + 1024, params + 0x9_0000, params + 512];
    const cells = [...texels.keys()].filter((i) => {
      const [x, y] = [(i % mine.winCols) - R, (i - (i % mine.winCols)) / mine.winCols - R];
      return x * x + y * y <= R * R && max(abs(x), abs(y)) >= 2;
    });
    u32At(memory, marginsAt, 16).set(margins);
    cells.forEach((i, at) => {
      writeRecord(memory, pairs + at * LOS_PAIR.BYTES, LOS_PAIR, {
        ax: 508,
        ay: 515,
        eyeAMm: 1700,
        tgtBMm: 1800,
        eyeBMm: -1,
        bx: 508 - R + (i % mine.winCols),
        by: 515 - R + (i - (i % mine.winCols)) / mine.winCols,
      });
    });
    writeRecord(memory, params, LOS_PARAMS, {
      ...mine.pages,
      ...size,
      pairs,
      out,
      margins: marginsAt,
      count: cells.length,
      outBytes: 2 * cells.length * LOS_OUT.BYTES,
      cellMm: 20_000,
      flags: 1,
    });
    expect(set.losBatch(ctx, params)).toBe(0);
    const words = u32At(memory, out, (2 * cells.length * LOS_OUT.BYTES) / 4);
    const wrong: number[] = [];
    let [differ, marginal] = [0, 0];
    cells.forEach((i, at) => {
      const [clear, required, , last] = [0, 1, 2, 3].map((n) => (words[8 * at + n] ?? 0) | 0);
      const [flags, rank] = [(last ?? 0) & 0xff, ((last ?? 0) >> 8) & 0xff];
      const texel = texels[i] ?? 0;
      const exact = classOfSight(flags);
      const isUnknown = exact === CLEARANCE_CLASS.unknown;
      const isSame =
        texel >>> 28 === exact &&
        (isUnknown
          ? requiredOf(texel) === REQUIRED_CM.unknown
          : ((texel >>> 24) & 15) === rank &&
            10 * requiredOf(texel) >= (required ?? 0) &&
            10 * requiredOf(texel) - (required ?? 0) < 10);
      // Seen or hidden is exact for a target of whole centimetres; the margin is an estimate.
      const isSeen = (n: number | undefined): boolean => n === 1 || n === 2;
      if (!isSame || isSeen(exact) !== isSeen(read[i])) wrong.push(i);
      if (exact !== read[i]) differ += 1;
      if (exact === 2 || exact === 3) marginal += 1;
      if (exact === 4 && read[i] !== 4 && (clear ?? 0) < -8000) wrong.push(i);
    });
    expect(wrong).toEqual([]);
    expect(marginal).toBeGreaterThan(100);
    expect(differ).toBeLessThan(cells.length / 20);

    const plane = { cols: 1601, rows: 1601 };
    const pages = wasm.put(flat(plane.cols, plane.rows));
    const whole = wasm.view(pages, plane, { observer: [800, 800], radius: 800, eyeMm: 2000 });
    // A target of 1 cm, because heights are rounded up to centimetres.
    expect(wasm.classify(whole.out, 10, new Array<number>(16).fill(0)).tally).toEqual({
      seen: 2_010_573,
      marginal: 0,
      hidden: 0,
      unknown: 0,
      notComputed: 552_628,
    });
  },
);
