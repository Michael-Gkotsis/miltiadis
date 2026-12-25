import { sha256TsFactory, toHex } from '@miltiadis/domain';
import { seededInts } from '@miltiadis/domain/testing';
import { expect, test } from 'vitest';
import type { FrameSpec } from '../../testing/index.ts';
import { viewBenches, type Asked, type Two } from '../../testing/views.ts';

/** SHA-256 over the viewsheds of the five places, by rays and by sight lines. */
const GOLDEN = '3c570214c372a701e34db4b8cfbc2fd6d597c055c0bf3d470c0919eed9d2982b';

test(
  'five viewsheds by rays and by sight lines have the known digest, with the kernels and with their twins',
  { tags: ['determinism', 'slow'] },
  async () => {
    const ints = seededInts(0x6d32_7431);
    const size = { cols: 700, rows: 560 };
    const knots = Array.from({ length: 24 * 20 }, () => ints.below(40_000));
    const spec: FrameSpec = {
      ...size,
      ground: {
        cols: size.cols,
        cells: Array.from({ length: size.cols * size.rows }, (_, i) => {
          const [x, y] = [i % size.cols, (i - (i % size.cols)) / size.cols];
          const [u, v] = [x % 32, y % 32];
          const at = ((y - v) / 32) * 24 + (x - u) / 32;
          const [sw = 0, se = 0, nw = 0, ne = 0] = [at, at + 1, at + 24, at + 25].map(
            (knot) => knots[knot],
          );
          const cm = (sw * (32 - u) + se * u) * (32 - v) + (nw * (32 - u) + ne * u) * v;
          return x === 333 && y > 300 ? null : (cm - (cm % 1024)) / 1024;
        }),
      },
      surface: { fill: 0, spots: [[380, 200, 420, 230, 48]] },
      ranks: [2, 7, 0],
    };
    const places: Two[] = [
      [350, 280],
      [511, 512],
      [60, 40],
      [690, 300],
      [400, 215],
    ];
    const asked: Omit<Asked, 'observer' | 'radius'> = {
      eyeMm: 1700,
      targetMm: 1700,
      curved: true,
      cellMm: 16_000,
      margins: new Array<number>(16).fill(4900),
    };
    for (const bench of await viewBenches()) {
      const digest = sha256TsFactory.create();
      const pages = bench.put(spec);
      for (const observer of places) {
        // Sight lines to every cell cost the cube of the radius.
        for (const [bySights, radius] of [
          [false, 90],
          [true, 32],
        ] as const) {
          const { out } = bench.view(pages, size, { ...asked, observer, radius, bySights });
          digest.update(new Uint8Array(out.buffer, out.byteOffset, out.byteLength).slice());
        }
      }
      expect.soft(toHex(digest.digest()), bench.set.id).toBe(GOLDEN);
    }
  },
);
