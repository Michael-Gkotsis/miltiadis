import { expect, test } from 'vitest';
import { createFrameRing, FRAME_RING_SLOTS } from './frame-ring.ts';

test(
  'the frame ring summarises the newest intervals, before and after it wraps',
  { tags: ['exit:M00-X09'] },
  () => {
    const ring = createFrameRing();
    const newest = new Float32Array(4);
    expect(ring.summary()).toEqual({ count: 0, p50Ms: 0, p95Ms: 0, p99Ms: 0, overBudget: 0 });
    for (const ms of [30, 10, 20]) ring.push(ms);
    // Nearest rank over three: the second, then the third twice.
    expect(ring.summary()).toEqual({ count: 3, p50Ms: 20, p95Ms: 30, p99Ms: 30, overBudget: 2 });
    expect(ring.latest(newest)).toBe(3);
    expect(Array.from(newest)).toEqual([30, 10, 20, 0]);

    // A full turn of 1 to 1024 pushes the three out; two more push out the 1 and the 2.
    for (let ms = 1; ms <= FRAME_RING_SLOTS; ms += 1) ring.push(ms);
    ring.push(2000);
    ring.push(2001);
    // Ranks 512, 973 and 1014 of 3 to 1024, 2000 and 2001; over 16.7 ms from 17 on.
    expect(ring.summary()).toEqual({
      count: 1024,
      p50Ms: 514,
      p95Ms: 975,
      p99Ms: 1016,
      overBudget: 1010,
    });
    expect(ring.latest(newest)).toBe(4);
    expect(Array.from(newest)).toEqual([1023, 1024, 2000, 2001]);
  },
);
