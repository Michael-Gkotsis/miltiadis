import type { Geodetic } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { hasOnlyBegun } from './only-begun.ts';

// SAFETY: a place as the tools hold it; the rule reads only that it is there.
const A = { latE7: 380000000, lonE7: 230000000 } as unknown as Geodetic;
const none = { line: null, held: null };
const draft = (tool: 'select' | 'distance' | 'area', points: number) => ({
  tool,
  points: Array.from({ length: points }, () => A),
  drag: null,
});

test(
  'a tool has only begun until what it drew can be ended and no place is picked up',
  { tags: ['hot:view'] },
  () => {
    const idle = draft('select', 0);
    expect.soft(hasOnlyBegun(null, none, idle)).toBe(false);
    expect.soft(hasOnlyBegun(null, none, draft('distance', 1))).toBe(true);
    expect.soft(hasOnlyBegun(null, none, draft('distance', 2))).toBe(false);
    expect.soft(hasOnlyBegun(null, none, draft('area', 2))).toBe(true);
    expect.soft(hasOnlyBegun(null, none, draft('area', 3))).toBe(false);

    for (const tool of ['sight', 'profile'] as const) {
      expect.soft(hasOnlyBegun(tool, { line: { a: A, b: null }, held: null }, idle)).toBe(true);
      expect.soft(hasOnlyBegun(tool, { line: { a: A, b: A }, held: null }, idle)).toBe(false);
      // An end that was picked up to be moved.
      expect.soft(hasOnlyBegun(tool, { line: { a: A, b: A }, held: 'b' }, idle)).toBe(true);
    }
    expect.soft(hasOnlyBegun('view', none, idle)).toBe(false);
    expect.soft(hasOnlyBegun('view', { line: null, held: 'observer' }, idle)).toBe(true);
    // An end of a line waits for its own tool, not for this one.
    expect.soft(hasOnlyBegun('view', { line: { a: A, b: A }, held: 'b' }, idle)).toBe(false);
  },
);
