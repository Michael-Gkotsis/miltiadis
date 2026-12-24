import { expect, test } from 'vitest';
import { frameHashOf, gridFrameOf, tileCountOf, tilesAtLevel } from './grid-frame.ts';
import type { PackFrame } from './pack-frame.ts';
import { utmZone } from './utm.ts';

const square = (sideM: number, hemisphere: 'N' | 'S' = 'N'): PackFrame => ({
  utmZone: utmZone(34),
  hemisphere,
  originEastingM: 512_000,
  originNorthingM: 4_096_000,
  widthM: sideM,
  heightM: sideM,
});

test(
  'the grid of a 20 km pack at 1 m has the levels and tiles of the plan',
  { tags: ['format'] },
  () => {
    const frame = gridFrameOf(square(20_480), 1000);
    expect(frame).toMatchObject({ cols: 20_480, rows: 20_480, levelCount: 7 });
    const sides = [0, 1, 2, 3, 4, 5, 6].map((level) => tilesAtLevel(frame.cols, level));
    expect(sides).toEqual([40, 20, 10, 5, 3, 2, 1]);
    expect(tileCountOf(frame)).toBe(2139);
    expect(gridFrameOf(square(512), 1000).levelCount, 'one tile').toBe(1);
    // The digest by Python: sha256(struct.pack('<BHHIIIqq', 7, 512, 34, 1000, 20480, 20480, ...)).
    expect(frameHashOf(frame)).toBe(
      '742aa419452c31bdebc2227c9c82e77269d62805cc15cb846fb195aca2c237c1',
    );
    expect(frameHashOf(gridFrameOf(square(20_480, 'S'), 1000))).toBe(
      '675565b784c8c3e8df88346cb4a5240c12ec5c15ad7f64b4c1c36710f7dfb91f',
    );
  },
);
