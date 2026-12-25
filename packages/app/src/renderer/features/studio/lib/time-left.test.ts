import { expect, test } from 'vitest';
import { createTimeLeft } from './time-left.ts';

test(
  'the time that a long video takes is known from three frames, and still frames count for little',
  { tags: ['hot:view'] },
  () => {
    // 100 frames move, then 200 stand still.
    const time = createTimeLeft(300, (frame) => frame < 100);
    expect(time.tries).toEqual([16, 50, 83]);
    expect(time.leftMs()).toBeNull();
    for (const [i, frame] of time.tries.entries()) time.took(frame, 1000 + 500 * i, true);
    expect(time.leftMs()).toBe(150_000);
    for (let frame = 0; frame < 100; frame += 1) time.took(frame, 1500);
    expect(time.leftMs()).toBe(0);
    time.took(100, 10);
    expect(time.leftMs()).toBe(1990);

    expect(createTimeLeft(300, (frame) => frame < 50).tries).toEqual([]);
  },
);
