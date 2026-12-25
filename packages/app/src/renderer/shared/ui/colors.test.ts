import { expect, test } from 'vitest';
import { colorsOf } from './colors.ts';
import type { ColorToken } from './tokens.ts';

const linear = (part: number): number =>
  part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;

/** Relative luminance (WCAG 2.2) of `#rrggbb`; of a see-through surface, as if nothing shone through. */
function luminance(hex: string): number {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) =>
    linear(Number.parseInt(hex.slice(at, at + 2), 16) / 255),
  );
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(one: string, other: string): number {
  const [low = 0, high = 0] = [luminance(one), luminance(other)].toSorted((a, b) => a - b);
  return (high + 0.05) / (low + 0.05);
}

const PANELS: readonly ColorToken[] = ['bg', 'chrome', 'surface', 'surface-raised', 'control'];
const WORDS: readonly ColorToken[] = ['ink', 'ink-2', 'muted', 'link', 'danger', 'success'];
const GROUNDS: readonly ColorToken[] = [
  ...(['map-ground', 'map-wood', 'map-scrub', 'map-field', 'map-built'] as const),
  ...(['map-rock', 'map-sand', 'map-wetland'] as const),
];

test(
  'in every look words read on the panels and on the map, and a drawing stands off the ground',
  { tags: ['hot:view'] },
  () => {
    for (const look of ['day', 'dark', 'night'] as const) {
      const color = colorsOf(look);
      const tooLow = (names: readonly ColorToken[], on: readonly ColorToken[], least: number) =>
        names.flatMap((name) =>
          on
            .filter((ground) => contrast(color[name], color[ground]) < least)
            .map((ground) => `${look}: ${name} on ${ground}`),
        );
      // 4.5 to 1 for words, 3 to 1 for what has to be seen but not read (WCAG 2.2, 1.4.3 and 1.4.11).
      expect.soft(tooLow(WORDS, PANELS, 4.5)).toEqual([]);
      expect.soft(tooLow(['on-accent'], ['accent'], 4.5)).toEqual([]);
      // What is chosen, such as an icon of the strip with its word.
      expect.soft(tooLow(['accent', 'ink'], ['selected'], 4.5)).toEqual([]);
      expect.soft(tooLow(['line-control'], ['surface', 'control'], 3)).toEqual([]);
      // The graph of heights: its line on the panel and on the ground, and the name of a snow field.
      expect.soft(tooLow(['accent', 'map-blocked'], ['surface', 'control'], 3)).toEqual([]);
      expect.soft(tooLow(['map-edge'], ['map-drawing-white'], 4.5)).toEqual([]);
      expect.soft(tooLow(['map-ink', 'map-grid', 'map-label'], ['map-halo'], 4.5)).toEqual([]);
      expect.soft(tooLow(['map-ink'], ['map-note'], 4.5)).toEqual([]);
      // A line is seen by its own colour or by its edge.
      const edges = tooLow(['map-edge'], GROUNDS, 3);
      const plain = tooLow(['map-drawing'], GROUNDS, 3);
      expect.soft(edges.length === 0 || plain.length === 0).toBe(true);
    }
  },
);
