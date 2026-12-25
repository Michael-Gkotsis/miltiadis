import { expect, test } from 'vitest';
import {
  frameCountOf,
  frameTimeMs,
  stepShareAt,
  timelineStateAt,
  WHOLE_SHARE,
  type TimelineStep,
} from './timeline.ts';

const step = (
  kind: TimelineStep['kind'],
  startMs: number,
  lengthMs: number,
  pace: TimelineStep['pace'] = 'even',
): TimelineStep => ({ kind, startMs, lengthMs, pace });

test(
  'a video has a frame at its start and at its end, and no frame drifts from its time',
  { tags: ['determinism'] },
  () => {
    // 16 s at 30 frames a second: 480 intervals, 481 frames.
    expect(frameCountOf(16_000, 30)).toBe(481);
    expect([0, 1, 2, 3, 480].map((i) => frameTimeMs(i, 30))).toEqual([0, 33, 66, 100, 16_000]);
    expect(frameCountOf(0, 25)).toBe(1);
    // A length between two frames ends at the frame before it.
    expect(frameCountOf(1_010, 25)).toBe(26);
  },
);

test(
  'a step runs from nothing to all of it, evenly or with a soft start and end',
  { tags: ['determinism'] },
  () => {
    const even = step('appears', 1_000, 4_000);
    expect([0, 999, 1_000, 2_000, 3_000, 5_000, 9_000].map((t) => stepShareAt(even, t))).toEqual([
      0,
      0,
      0,
      16_384,
      32_768,
      WHOLE_SHARE,
      WHOLE_SHARE,
    ]);
    // 3x^2 - 2x^3 at 1/4, 1/2 and 3/4: 10/64, 1/2 and 54/64.
    const eased = step('appears', 1_000, 4_000, 'eased');
    expect([2_000, 3_000, 4_000].map((t) => stepShareAt(eased, t))).toEqual([
      10_240, 32_768, 55_296,
    ]);
    expect(stepShareAt(step('appears', 500, 0), 499)).toBe(0);
    expect(stepShareAt(step('appears', 500, 0), 500)).toBe(WHOLE_SHARE);
  },
);

test(
  'a thing is hidden until it appears, stays, takes its changes in order, and can leave and come back',
  { tags: ['determinism'] },
  () => {
    const red = step('changes', 3_000, 1_000);
    const wide = step('changes', 3_500, 1_000);
    const steps = [
      step('leaves', 6_000, 1_000),
      wide,
      step('appears', 1_000, 1_000),
      red,
      step('appears', 9_000, 0),
    ];
    const at = (ms: number) => timelineStateAt(steps, ms);
    expect([0, 1_500, 2_500, 6_250, 8_000, 9_000].map((ms) => at(ms).presence)).toEqual([
      0,
      32_768,
      WHOLE_SHARE,
      49_152,
      0,
      WHOLE_SHARE,
    ]);
    expect(at(2_999).changes).toEqual([]);
    expect(at(3_750).changes).toEqual([
      { step: red, share: 49_152 },
      { step: wide, share: 16_384 },
    ]);
    // Without a step that makes it appear, a thing is there from the start.
    expect(timelineStateAt([red], 0)).toEqual({ presence: WHOLE_SHARE, by: null, changes: [] });
    expect(timelineStateAt([step('leaves', 500, 0)], 0).presence).toBe(WHOLE_SHARE);
  },
);
