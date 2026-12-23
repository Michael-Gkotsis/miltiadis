import { parseReferenceText, type ReferenceSystemId } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { positionCopyText, positionText } from './position-text.ts';

// Landmark alpha of the fixture pack.
const ALPHA = { latDeg: 38.00165228, lonDeg: 23.99349318 };

test(
  'what is copied names its system wherever it is not WGS 84 and reads back to its place in go-to, ' +
    'and a place without a reference says whether it lies outside the area of the system',
  { tags: ['hot:geo'] },
  () => {
    const rows: readonly (readonly [ReferenceSystemId, string])[] = [
      ['wgs84-mgrs', '34S GH 62843 10228'],
      ['ed50-mgrs', '34S GH 62906 10410 (ED50)'],
      ['ggrs87-tm87', 'E 499279 N 4205710 (TM87)'],
    ];
    for (const [system, expected] of rows) {
      const copied = positionCopyText(system, ALPHA, 5);
      expect.soft(copied, system).toBe(expected);
      const back = parseReferenceText(copied ?? '', system);
      const { latDeg, lonDeg } = back.ok ? back.value.position : { latDeg: NaN, lonDeg: NaN };
      expect.soft(latDeg, system).toBeCloseTo(ALPHA.latDeg, 4);
      expect.soft(lonDeg, system).toBeCloseTo(ALPHA.lonDeg, 4);
    }
    const cairo = { latDeg: 30.05, lonDeg: 31.25 };
    const pole = { latDeg: 85, lonDeg: 23 };
    expect.soft(positionText('ggrs87-tm87', cairo, 5)).toEqual({ text: null, isOutsideArea: true });
    expect.soft(positionCopyText('ed50-mgrs', cairo, 5)).toBeNull();
    expect.soft(positionText('wgs84-mgrs', pole, 5)).toEqual({ text: null, isOutsideArea: false });
  },
);
