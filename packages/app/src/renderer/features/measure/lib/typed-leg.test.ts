import { expect, test } from 'vitest';
import type { Geodetic } from '@miltiadis/domain';
import type { BearingReference } from '@/shared/config/index.ts';
import { directionOf, type North } from '@/shared/lib/index.ts';
import { endOfLeg, figureOf } from './typed-leg.ts';

const FROM: Geodetic = { latDeg: 38.00165228, lonDeg: 23.99349318 };
const DEGREES_PER_UNIT = 360 / 2 ** 32;

test(
  'a leg by numbers reads back as the bearing and the length that were typed, from every north',
  { tags: ['hot:geo'] },
  () => {
    const norths = (['grid', 'true', 'magnetic'] as const).flatMap((reference: BearingReference) =>
      (['wgs84-mgrs', 'ggrs87-tm87'] as const).map((system): North => ({
        reference,
        system,
        decimalYear: 2026.9,
      })),
    );
    for (const north of norths) {
      for (const degrees of [0, 60, 180.5, 359.9]) {
        for (const metres of [0.5, 1200, 90_000]) {
          const end = endOfLeg(FROM, degrees, metres, north);
          const read = end === null ? null : directionOf(FROM, end, north);
          const off = ((read?.value ?? 0) * DEGREES_PER_UNIT - degrees + 540) % 360;
          // A few metres of a grid are read to about a millimetre.
          expect.soft(Math.abs(off - 180)).toBeLessThan(metres < 1 ? 0.2 : 0.001);
          expect.soft(Math.abs((read?.distanceM ?? 0) - metres)).toBeLessThan(0.002);
        }
      }
    }
    const cairo = { latDeg: 30.05, lonDeg: 31.25 };
    const tm87 = { reference: 'grid', system: 'ggrs87-tm87', decimalYear: 2026.9 } as const;
    expect.soft(endOfLeg(cairo, 60, 1200, tm87)).toBeNull();
    expect
      .soft(['060', '12,5', '361', '-3', '', '6 0'].map((text) => figureOf(text, 0, 360)))
      .toEqual([60, 12.5, null, null, null, null]);
  },
);
