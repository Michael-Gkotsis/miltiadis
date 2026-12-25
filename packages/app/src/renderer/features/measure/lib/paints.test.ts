import { expect, test } from 'vitest';
import { colorsOf } from '@/shared/ui/index.ts';
import { PAINTS } from '../model/measurement.ts';
import { colorOf, edgeOf, FILES, PAGE, paletteOf } from './paints.ts';

test(
  'a drawing has the colours of the map it is on, and in a file those of the usual map',
  { tags: ['hot:view'] },
  () => {
    const [usual, night] = [paletteOf(colorsOf('dark')), paletteOf(colorsOf('night'))];
    // Kept, since every drawing asks for it at every change.
    expect.soft(paletteOf(colorsOf('night'))).toBe(night);
    expect.soft(FILES).toEqual(usual);
    for (const paint of [null, ...PAINTS]) {
      // Dimmed, but never the same as its own edge.
      expect.soft(colorOf(paint, night), String(paint)).not.toBe(colorOf(paint, usual));
      for (const palette of [usual, night]) {
        expect.soft(edgeOf(paint, palette)).not.toBe(colorOf(paint, palette));
      }
    }
    // The page names its colours, so that it needs no telling.
    expect.soft(colorOf('blue', PAGE)).toBe('var(--map-friendly)');
  },
);
