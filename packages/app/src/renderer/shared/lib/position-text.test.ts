import { parseReferenceText, type ReferenceSystemId } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { degreesText, positionCopyText, positionText, systemName } from './position-text.ts';

// Landmark alpha of the fixture pack.
const ALPHA = { latDeg: 38.00165228, lonDeg: 23.99349318 };

test(
  'what is copied names its system and reads back to its place in go-to under every chosen system, ' +
    'and a place without a reference says whether it lies outside the area of the system',
  { tags: ['hot:geo'] },
  () => {
    const rows: readonly (readonly [ReferenceSystemId, string])[] = [
      ['wgs84-mgrs', '34S GH 62843 10228 (WGS 84)'],
      ['ed50-mgrs', '34S GH 62906 10410 (ED50)'],
      ['ggrs87-tm87', 'E 499279 N 4205710 (TM87)'],
    ];
    for (const [system, expected] of rows) {
      const copied = positionCopyText(system, ALPHA, 5);
      expect.soft(copied, system).toBe(expected);
      for (const [chosen] of rows) {
        const back = parseReferenceText(copied ?? '', chosen);
        if (!back.ok) {
          // A text of another kind of grid is refused, never read as a wrong place.
          expect.soft(back.error.code, `${system} under ${chosen}`).toBe('coord.grid-mismatch');
          continue;
        }
        const { latDeg, lonDeg } = back.value.position;
        expect.soft(latDeg, `${system} under ${chosen}`).toBeCloseTo(ALPHA.latDeg, 4);
        expect.soft(lonDeg, `${system} under ${chosen}`).toBeCloseTo(ALPHA.lonDeg, 4);
      }
    }
    // Greek says its own name on the screen, never in what is copied.
    expect.soft(systemName('ggrs87-tm87', 'el')).toBe('ΕΓΣΑ87');
    expect.soft(systemName('ggrs87-tm87', 'en')).toBe('TM87');
    // Degrees are of WGS 84 whatever is chosen, and carry a point in every language.
    expect.soft(degreesText(ALPHA)).toBe('38.00165, 23.99349');
    const degrees = parseReferenceText(degreesText(ALPHA), 'ggrs87-tm87');
    expect.soft(degrees.ok && degrees.value.position.latDeg).toBeCloseTo(38.00165, 9);
    const cairo = { latDeg: 30.05, lonDeg: 31.25 };
    const pole = { latDeg: 85, lonDeg: 23 };
    expect.soft(positionText('ggrs87-tm87', cairo, 5)).toEqual({ text: null, isOutsideArea: true });
    expect.soft(positionCopyText('ed50-mgrs', cairo, 5)).toBeNull();
    expect.soft(positionText('wgs84-mgrs', pole, 5)).toEqual({ text: null, isOutsideArea: false });
  },
);
