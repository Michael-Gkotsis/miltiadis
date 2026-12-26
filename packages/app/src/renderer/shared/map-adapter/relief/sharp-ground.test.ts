import { expect, test } from 'vitest';
import { createSharpGround } from './sharp-ground.ts';

type GroundMap = Parameters<typeof createSharpGround>[0];

test(
  'without the filter of the card the ground is not blurred far, and the photo is finest on raised ground',
  { tags: ['hot:view'] },
  () => {
    const drawn = (isFiltered: boolean) => {
      const limits: unknown[] = [];
      const details: unknown[] = [];
      let tried = 0;
      const gl = {
        TEXTURE_MAX_LOD: 'most',
        texParameterf: (_: unknown, name: unknown, value: unknown) => limits.push([name, value]),
      };
      const painter = {
        context: { gl },
        acquireRTT: (size: number) => ({ size, texture: { bind: () => undefined } }),
      };
      const map = {
        painter,
        getSource: () => ({}),
        setSourceTileLodParams: (...detail: unknown[]) => details.push(detail),
      } as unknown as GroundMap;
      const ground = createSharpGround(
        map,
        () => ['photo'],
        () => {
          tried += 1;
          return isFiltered;
        },
      );
      ground.apply(false);
      expect.soft(tried).toBe(0);
      ground.apply(true);
      ground.apply(true);
      expect.soft(painter.acquireRTT(2048).size).toBe(2048);
      expect.soft(tried).toBe(1);
      return { limits, details };
    };

    expect.soft(drawn(true).limits).toEqual([]);
    const { limits, details } = drawn(false);
    // Once for each texture, however often a style came.
    expect.soft(limits).toEqual([['most', 1]]);
    expect.soft(details).toEqual([
      [9.314, 3, 'photo'],
      [6.5, 20, 'photo'],
      [6.5, 20, 'photo'],
    ]);
  },
);
