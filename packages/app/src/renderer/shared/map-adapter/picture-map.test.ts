/** The size of a picture in the map's own pixels, and a style whose sizes grow (M02-T103). */
import { expect, test } from 'vitest';
import { cssSizeOf, ratioFor } from './picture-map.ts';
import { grown } from './style/grown.ts';

test(
  'a picture gets at least its dots, cut evenly, and holds all that the window shows',
  { tags: ['format'] },
  () => {
    for (const ratio of [0.8, 1, 1.5, 2, 3.125, 4.1667]) {
      for (const dots of [720, 1081, 1920, 3185, 4724]) {
        const over = Math.round(cssSizeOf(dots, ratio) * ratio) - dots;
        expect(over).toBeGreaterThanOrEqual(0);
        expect(over).toBeLessThan(8 * ratio + 1);
        // At an even whole ratio an odd size cannot meet it.
        if (ratio !== 2 || dots % 2 === 0) expect(over % 2).toBe(0);
      }
    }
    expect(ratioFor({ width: 1000, height: 900 }, { widthPx: 1920, heightPx: 1080 })).toBe(1.2);
  },
);

test(
  'sizes grow in every way that a style writes them, and nothing else does',
  { tags: ['format'] },
  () => {
    const [line] = grown(
      [
        {
          id: 'a',
          type: 'line',
          source: 's',
          paint: {
            'line-width': ['interpolate', ['linear'], ['zoom'], 10, 1, 14, ['get', 'width']],
            'line-gap-width': ['step', ['zoom'], 1, 12, 2],
            'line-offset': ['get', 'offset'],
            'line-dasharray': [2, 1],
          },
        },
      ],
      3,
    );
    expect(line?.paint).toEqual({
      'line-width': ['interpolate', ['linear'], ['zoom'], 10, 3, 14, ['*', 3, ['get', 'width']]],
      'line-gap-width': ['step', ['zoom'], 3, 12, 6],
      'line-offset': ['*', 3, ['get', 'offset']],
      'line-dasharray': [2, 1],
    });
  },
);
