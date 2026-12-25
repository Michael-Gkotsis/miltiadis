import { geodesicInverse } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { addWorkspaceMessages, createI18n } from '@/shared/i18n/index.ts';
import { readGoTo } from './go-to.ts';

// Landmark alpha of the fixture pack.
const ALPHA = { latDeg: 38.00165228, lonDeg: 23.99349318 };

test(
  'go-to reads a reference back to its place and says why any other text is no position',
  { tags: ['hot:geo'] },
  () => {
    for (const text of ['34S GH 62843 10228', '34sgh6284310228', '38.00165228, 23.99349318']) {
      const read = readGoTo(text, 'wgs84-mgrs');
      const line = read.ok ? geodesicInverse(ALPHA, read.position) : null;
      const offM = line?.ok === true ? line.value.distanceM : Infinity;
      expect.soft(offM, text).toBeLessThan(1.5);
    }
    const refused: readonly (readonly [text: string, problem: string])[] = [
      ['somewhere', 'syntax'],
      ['95, 200', 'range'],
      ['739574 4206343', 'zone'],
      ['ED50 34S GH 12 34', 'otherSystem'],
      ['ED50 38.0, 24.0', 'degreesDatum'],
      ['34S GH 123', 'mgrsDigits'],
      ['61S GH 12 34', 'mgrsZone'],
      ['34S ZZ 12 34', 'mgrsSquare'],
      ['Z AH 00000 00000', 'mgrsPolar'],
    ];
    const i18n = createI18n();
    addWorkspaceMessages(i18n);
    for (const [text, problem] of refused) {
      const read = readGoTo(text, 'wgs84-mgrs');
      expect.soft(read.ok ? 'a position' : read.problem, text).toBe(problem);
      expect.soft(i18n.exists(`status-bar:goTo.error.${problem}`), problem).toBe(true);
    }
  },
);
