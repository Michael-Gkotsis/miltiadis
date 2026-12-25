import { packFrameOf } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { placeOf } from '@/shared/lib/index.ts';
import { sightAngleOf } from '../lib/section.ts';
import { answerLine, type Service } from './answers.ts';

const frame = packFrameOf({
  frame: {
    utmZone: 35,
    hemisphere: 'N',
    originEastingM: 500_000,
    originNorthingM: 4_200_000,
    widthM: 4000,
    heightM: 4000,
  },
});

/** The mark of the terrain service for a height that is not known. */
const NO_HEIGHT = -2_147_483_648;

test(
  'a sight line from a place without a height has the ground that is known and no line',
  { tags: ['hot:view'] },
  async () => {
    const [a, b] = [placeOf(frame, { xMm: 0, yMm: 0 }), placeOf(frame, { xMm: 4000, yMm: 0 })];
    if (a === null || b === null) throw new Error('not on the grid');
    const [from, to] = [
      { xMm: 0, yMm: 0 },
      { xMm: 4000, yMm: 0 },
    ];
    const answerWith = (blockMm: number[], lineMm: number[]) => {
      const profile = { blockMm: Int32Array.from(blockMm), lineMm: Int32Array.from(lineMm) };
      const fromA = { firstBlockDistMm: null };
      const value = { from, to, lengthMm: 4000, cellMm: 2000, dropMm: 0, fromA, profile };
      // SAFETY: the question for a sight line uses only this part of the service.
      const terrain = {
        lineOfSight: () => Promise.resolve({ ok: true, value }),
      } as unknown as Service;
      const heights = { observerMm: 2000, targetMm: 1000 };
      const how = { blockMode: 'surface', isCurved: true } as const;
      return answerLine(terrain, frame, { kind: 'sight', a, b, ...heights, ...how });
    };
    const missing = await answerWith([NO_HEIGHT, 5000, 6000], [NO_HEIGHT, NO_HEIGHT, NO_HEIGHT]);
    if (typeof missing === 'string') throw new Error(missing);
    expect.soft(missing.section.groundMm).toEqual([null, 5000, 6000]);
    expect.soft(missing.section.lineMm).toBeNull();
    expect.soft(sightAngleOf(missing.section)).toBeNull();

    // A gap between two known ends leaves the line.
    const gap = await answerWith([1000, NO_HEIGHT, 6000], [3000, 5000, 7000]);
    expect(gap).toMatchObject({
      section: { groundMm: [1000, null, 6000], lineMm: [3000, 5000, 7000] },
    });
  },
);
