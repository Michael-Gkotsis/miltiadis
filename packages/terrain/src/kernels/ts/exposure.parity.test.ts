import {
  COUNTERS,
  EXPOSURE_PARAMS,
  EXPOSURE_VIEW,
  FIXED_BYTES,
  SIZES,
} from '@miltiadis/domain/layout';
import { expect, inject, test } from 'vitest';
import { scratchOffset, u32At, writeRecord } from '../../memory/views.ts';
import { POOL_BLOCKS, viewBenches } from '../../testing/views.ts';
import { STATUS } from '../abi.generated.ts';

declare module 'vitest' {
  export interface ProvidedContext {
    /** The text of `crates/kernels-check/vectors/exposure.json`, worked out cell by cell in Python. */
    katExposureText: string;
  }
}

interface Vectors {
  readonly cases: readonly {
    readonly name: string;
    readonly cols: number;
    readonly rows: number;
    readonly targetMm: number;
    readonly margins: readonly number[];
    readonly views: readonly {
      readonly cols: number;
      readonly rows: number;
      readonly col: number;
      readonly row: number;
      readonly texels: readonly number[];
    }[];
    readonly want: readonly number[];
    readonly read: number;
  }[];
}

test(
  'the count of observers is the one worked out by hand in both kernel sets, whatever the order and the shares of rows',
  { tags: ['determinism'] },
  async () => {
    // SAFETY: the file is committed, and the asserts below fail on any other shape.
    const { cases } = JSON.parse(inject('katExposureText')) as Vectors;
    expect(cases.length).toBeGreaterThanOrEqual(5);
    for (const kernels of await viewBenches()) {
      const { memory, set, ctx } = kernels;
      const params = scratchOffset(0);
      const [margins, records] = [params + 512, params + 1024];
      const heap = FIXED_BYTES + POOL_BLOCKS * SIZES.poolBlockBytes;
      for (const { name, cols, rows, targetMm, views, want, read, ...given } of cases) {
        for (const order of [views, [...views].reverse()]) {
          u32At(memory, margins, 16).set(given.margins);
          let next = heap;
          order.forEach(({ texels, ...place }, i) => {
            u32At(memory, next, texels.length).set(texels);
            const at = records + i * EXPOSURE_VIEW.BYTES;
            writeRecord(memory, at, EXPOSURE_VIEW, { ...place, texels: next });
            next += 4 * texels.length;
          });
          // What an earlier count left there must not stay.
          const found = u32At(memory, next, cols * rows).fill(0xffff_ffff);
          const half = rows >> 1;
          const cells = kernels.counted(COUNTERS.exposureCells, () => {
            for (const [first, end] of [
              [half, rows],
              [0, half],
            ]) {
              writeRecord(memory, params, EXPOSURE_PARAMS, {
                views: records,
                viewCount: views.length,
                out: next,
                cols,
                rows,
                first: first ?? 0,
                end: end ?? 0,
                targetMm,
                margins,
              });
              expect(set.exposure(ctx, params), `${name}, ${set.id}`).toBe(STATUS.ok);
            }
          });
          expect([...found], `${name}, ${set.id}`).toEqual(want);
          expect(cells, `${name}, ${set.id}`).toBe(read);
        }
      }
    }
  },
);
