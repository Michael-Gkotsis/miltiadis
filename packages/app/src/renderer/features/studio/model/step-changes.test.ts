import { expect, test } from 'vitest';
import type { SavedStep } from '@miltiadis/domain';
import { createProjectDocument, poseOf } from '@/entities/map-project/index.ts';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { createStepChanges } from './step-changes.ts';
import { STUDIO_PART } from './studio-part.ts';
import { createVideos } from './videos.ts';

const VIEW = {
  latE8: 4_000_000_000,
  lonE8: 2_000_000_000,
  zoomMilli: 10_000,
  bearingMilliDeg: 0,
  pitchMilliDeg: 0,
  is3d: false,
  heightScaleMilli: 1000,
  centreHeightMm: null,
};

test(
  'each moment keeps the view that was taken there, and a view that follows a line goes with all its changes',
  { tags: ['hot:view'] },
  () => {
    const document = createProjectDocument();
    const videos = createVideos(document);
    videos.makeFrom({ name: '', view: VIEW }, [
      { of: 'drawing', id: 4, sort: 'line', rings: 0, hasFill: false, hasLabel: false, on: null },
    ]);
    const now = { atMs: 0, stepId: 0, zoom: 11 };
    const video = () => document.get(STUDIO_PART).videos[0] ?? null;
    const views = (): readonly SavedStep[] =>
      video()?.steps.filter(({ thing }) => thing.of === 'view') ?? [];
    const steps = createStepChanges({
      videos,
      video,
      step: () => video()?.steps.find(({ id }) => id === now.stepId) ?? null,
      // SAFETY: only the view of the map is read.
      mapNow: () =>
        ({
          camera: { pose: () => ({ ...poseOf(VIEW), zoom: now.zoom }) },
        }) as unknown as MapAdapter,
      placeOn: (_line, share) => ({ latDeg: 40, lonDeg: 20 + share }),
      atMs: () => now.atMs,
      pick: (stepId) => {
        now.stepId = stepId;
      },
      onView: () => undefined,
      goTo: (ms) => {
        now.atMs = ms;
      },
    });
    const takeAt = (atMs: number, zoom: number): void => {
      Object.assign(now, { atMs, zoom });
      steps.takeView();
    };
    takeAt(2000, 12);
    takeAt(6000, 13);
    // Again at the same moment: another view for it.
    takeAt(6000, 14);
    expect(views().map(({ startMs, view }) => [startMs, view?.zoomMilli])).toEqual([
      [500, 12_000],
      [4500, 14_000],
    ]);
    // The card's button is for its own step, whatever moment is shown.
    Object.assign(now, { atMs: 6000, zoom: 15, stepId: views()[0]?.id });
    steps.replaceView();
    expect(views().map(({ view }) => view?.zoomMilli)).toEqual([15_000, 14_000]);
    expect(now.atMs).toBe(2000);
    for (const { id } of views()) videos.removeStep(video()?.id ?? 0, id);

    const line = (): SavedStep => {
      const found = video()?.steps.find(({ thing }) => thing.of === 'drawing');
      if (found === undefined) throw new Error('no line');
      return found;
    };
    const id = video()?.id ?? 0;
    now.stepId = line().id;
    steps.follow(true);
    const change = { isBackwards: true, toShare: 30_000, startMs: 1000, lengthMs: 900 } as const;
    videos.changeStep(id, line().id, { ...change, pace: 'eased' });
    expect(views()).toMatchObject([{ ...change, pace: 'eased', follows: 4 }]);
    expect(steps.isFollowed(line())).toBe(true);
    // Drawn over the time line: each move starts from the steps of the press.
    const drag = (moved: number, places: readonly number[]): void => {
      const press = video()?.steps ?? [];
      for (const startMs of places) {
        const recipe = () => press.map((each) => (each.id === moved ? { ...each, startMs } : each));
        videos.editSteps(id, recipe, `drag-${String(moved)}`, press);
      }
    };
    drag(views()[0]?.id ?? 0, [1100, 1400, 5000]);
    expect(views()).toMatchObject([{ startMs: 5000 }]);
    drag(line().id, [3000, 5000, 7000]);
    expect(views()).toMatchObject([{ startMs: 5000 }]);
    document.undo();
    document.undo();
    // Moved by itself it goes its own way, and the line leaves it there.
    const [view] = views();
    videos.changeStep(id, view?.id ?? 0, { startMs: 3000 });
    videos.changeStep(id, line().id, { startMs: 0 });
    expect(views()).toMatchObject([{ startMs: 3000 }]);
    steps.follow(true);
    videos.changeStep(id, line().id, { way: 'fade' });
    expect(views()).toHaveLength(1);
  },
);
