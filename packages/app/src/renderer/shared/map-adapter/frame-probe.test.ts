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

test(
  'while the motion is held no gap and no rest ends it: a slow frame is a frame',
  { tags: ['hot:view'] },
  () => {
    const probe = createFrameProbe();
    probe.frame(0);
    const release = probe.hold();
    // The time before the movement is no frame of it; 340 ms and a rest within it both are.
    const intervals = [500, 516, 856].map((nowMs) => probe.frame(nowMs));
    probe.rest();
    intervals.push(probe.frame(1056));
    release();
    release();
    intervals.push(probe.frame(1072), probe.frame(1500));
    expect(intervals).toEqual([null, 16, 340, 200, 16, null]);
  },
);
