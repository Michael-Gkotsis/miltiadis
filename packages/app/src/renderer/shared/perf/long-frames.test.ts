import { expect, test } from 'vitest';
import { LATE_FOR_MS, longestOf, longFrameOf } from './long-frames.ts';

test(
  'the longest frame of late is told with the time its drawing took',
  { tags: ['hot:view'] },
  () => {
    const old = longFrameOf({ startTime: 0, duration: 400, renderStart: 100 });
    const drawn = longFrameOf({ startTime: 5000, duration: 80, renderStart: 5030 });
    const unseen = longFrameOf({ startTime: 6000, duration: 60, renderStart: 0 });
    expect.soft(drawn).toEqual({ atMs: 5000, ms: 80, drawingMs: 50 });
    expect.soft(unseen.drawingMs).toBe(0);
    expect.soft(longestOf([old, drawn, unseen], 7000)).toBe(old);
    expect.soft(longestOf([old, drawn, unseen], LATE_FOR_MS + 5000)).toBe(drawn);
    expect.soft(longestOf([old], LATE_FOR_MS + 5000)).toBeNull();
  },
);
