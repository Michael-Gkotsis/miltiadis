/** What of the ground a video sees (M02-T105). */
import type { SavedMapView, SavedStep, SavedVideo } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { viewsOf } from './frames.ts';

const VIEW: SavedMapView = {
  latE8: 4_000_000_000,
  lonE8: 2_000_000_000,
  zoomMilli: 14_000,
  bearingMilliDeg: 0,
  pitchMilliDeg: 0,
  is3d: false,
  heightScaleMilli: 1000,
  centreHeightMm: null,
};

test(
  'every place that a video shows is among its views, also one that it cuts to for a moment',
  { tags: ['hot:view'] },
  () => {
    const cut = (id: number, startMs: number, lonE8: number, lengthMs = 0) =>
      ({
        id,
        thing: { of: 'view' },
        kind: 'changes',
        startMs,
        lengthMs,
        pace: 'even',
        change: null,
        follows: null,
        view: { ...VIEW, lonE8 },
      }) as unknown as SavedStep;
    const video = {
      shape: 'wide',
      lengthMs: 3_600_000,
      view: VIEW,
      steps: [
        cut(1, 300, 2_100_000_000),
        cut(2, 450, VIEW.lonE8),
        cut(3, 5000, 2_010_000_000, 1000),
      ],
    } as unknown as SavedVideo;
    const middles = viewsOf(video, () => null).map(({ west, east }) => (west + east) / 2);
    // Two cuts, then a move with a look every quarter of a second.
    expect(middles.map((lon) => Number(lon.toFixed(3)))).toEqual([
      20, 21, 20, 20.025, 20.05, 20.075, 20.1,
    ]);
  },
);
