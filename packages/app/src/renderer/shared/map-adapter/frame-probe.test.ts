import { expect, test } from 'vitest';
import { createFrameProbe } from './frame-probe.ts';

test(
  'a frame time is the interval within one movement, and every frame is counted',
  { tags: ['hot:view'] },
  () => {
    const probe = createFrameProbe();
    // A movement, a pause of 101 ms that is no frame time, and a map at rest before the last frame.
    const intervals = [10, 26, 126, 227, 243].map((nowMs) => probe.frame(nowMs));
    probe.rest();
    intervals.push(probe.frame(250));
    expect(intervals).toEqual([null, 16, 100, null, 16, null]);
    expect(probe.drawn()).toBe(6);
  },
);
