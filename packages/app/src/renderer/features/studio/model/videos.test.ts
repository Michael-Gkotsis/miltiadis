/** Videos in the project, and what a moment of one shows (M02-T105). */
import type { SavedMapView } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { createProjectDocument } from '@/entities/map-project/index.ts';
import { momentOf, viewBetween } from '@/entities/moment/index.ts';
import { STUDIO_PART } from './studio-part.ts';
import { createVideos } from './videos.ts';

const VIEW: SavedMapView = {
  latE8: 4_000_000_000,
  lonE8: 2_000_000_000,
  zoomMilli: 10_000,
  bearingMilliDeg: 350_000,
  pitchMilliDeg: 0,
  is3d: false,
  heightScaleMilli: 1000,
  centreHeightMm: null,
};

const WHOLE = { rings: 0, hasFill: true, hasLabel: true, on: null };

test(
  'a video made from all drawings shows one after the other, is saved whole, and is undone in one step',
  { tags: ['format'] },
  () => {
    const document = createProjectDocument();
    const videos = createVideos(document);
    const id = videos.makeFrom({ name: 'Way', view: VIEW }, [
      { of: 'drawing', id: 4, sort: 'line', ...WHOLE },
      { of: 'drawing', id: 5, sort: 'rings', ...WHOLE, rings: 2 },
      { of: 'drawing', id: 6, sort: 'place', ...WHOLE, on: { id: 4, share: 0.5 } },
      { of: 'kept', id: 1, sort: 'line', ...WHOLE },
    ]);
    if (id === null) throw new Error('not added');
    const [video] = document.get(STUDIO_PART).videos;
    if (video === undefined) throw new Error('no video');
    const entry = STUDIO_PART.write(document.get(STUDIO_PART));
    if (entry === null) throw new Error('nothing to save');
    expect(STUDIO_PART.read(entry.data)).toEqual({ ok: true, value: document.get(STUDIO_PART) });

    const at = (ms: number, key: string) => momentOf(video, ms).shown.get(key);
    expect(at(0, 'drawing/4/line')?.opacity).toBe(0);
    expect(at(2000, 'drawing/4/line')).toMatchObject({ opacity: 1, from: 0, to: 0.5 });
    expect(at(2000, 'drawing/4/label')?.opacity).toBe(0);
    // What stands halfway along a line appears as the line comes to it.
    expect([at(1999, 'drawing/6/all')?.opacity, at(2500, 'drawing/6/all')?.opacity]).toEqual([
      0, 1,
    ]);
    expect(at(2000, 'drawing/5/ring/0')?.opacity).toBe(0);
    for (const [key, shown] of momentOf(video, video.lengthMs).shown) {
      expect(shown, key).toMatchObject({ opacity: 1, from: 0, to: 1, grown: 1 });
    }

    // A line in two steps goes on; what it had is not taken away.
    const [step] = video.steps;
    if (step === undefined) throw new Error('no step');
    videos.changeStep(id, step.id, { toShare: 16_384 });
    videos.addStep(id, { ...step, startMs: 60_000, fromShare: 16_384 });
    const [longer] = document.get(STUDIO_PART).videos;
    if (longer === undefined) throw new Error('no video');
    expect(longer.lengthMs).toBe(63_000);
    expect(momentOf(longer, 60_000).shown.get('drawing/4/line')).toMatchObject({
      opacity: 1,
      from: 0,
      to: 0.25,
    });
    expect(momentOf(longer, 63_000).shown.get('drawing/4/line')).toMatchObject({ from: 0, to: 1 });

    // What the entry would refuse is brought to its limits, so that the project can always be saved.
    videos.changeStep(id, step.id, { startMs: -5, lengthMs: 9e9, toShare: Number.NaN });
    videos.change(id, { name: 'x'.repeat(999) });
    const kept = video.steps.find(({ thing }) => thing.of === 'kept');
    if (kept === undefined) throw new Error('no kept line');
    videos.changeStep(id, kept.id, { kind: 'changes' });
    const odd = STUDIO_PART.write(document.get(STUDIO_PART));
    expect(odd && STUDIO_PART.read(odd.data).ok).toBe(true);

    // Only a change of what is kept makes an entry that older versions cannot read.
    const change = {
      paint: 'red',
      line: null,
      widthPx: null,
      fill: null,
      strengthPct: null,
      text: null,
      sizePx: null,
      radiusMm: null,
      place: null,
    } as const;
    const saved = () =>
      new TextDecoder().decode(STUDIO_PART.write(document.get(STUDIO_PART))?.data);
    videos.changeStep(id, step.id, { kind: 'changes', change: { ...change, targetMm: null } });
    expect(saved()).toContain('"schemaVersion": 1');
    expect(saved()).not.toContain('targetMm');
    videos.addStep(id, { ...kept, kind: 'changes', change: { ...change, targetMm: 9000 } });
    expect(saved()).toContain('"schemaVersion": 2');

    for (let i = 0; i < 8; i += 1) document.undo();
    expect(document.get(STUDIO_PART).videos).toEqual([]);
    expect(videos.add({ name: '', view: VIEW })).toBeGreaterThan(longer.steps.at(-1)?.id ?? 0);
  },
);

test(
  'a view turns the shorter way, zooms about one place and raises the ground evenly',
  { tags: ['format'] },
  () => {
    const to = { ...VIEW, lonE8: 2_100_000_000, zoomMilli: 12_000, bearingMilliDeg: 20_000 };
    expect(viewBetween(VIEW, to, 0)).toBe(VIEW);
    expect(viewBetween(VIEW, to, 1)).toBe(to);
    const half = viewBetween(VIEW, to, 0.5);
    expect(half).toMatchObject({ zoomMilli: 11_000, bearingMilliDeg: 5000 });
    // The place that both views have at the same spot of the screen keeps to it: x = c + d / 2^zoom.
    const spot = (view: SavedMapView, place: number): number =>
      (place - view.lonE8) * 2 ** (view.zoomMilli / 1000);
    const fixed = (to.lonE8 * 4 - VIEW.lonE8) / 3;
    expect(spot(half, fixed) / spot(VIEW, fixed)).toBeCloseTo(1, 6);
    expect(spot(to, fixed) / spot(VIEW, fixed)).toBeCloseTo(1, 6);

    // Flat ground rises out of nothing; between two raised views the middle keeps to a straight line.
    const raised = { ...VIEW, is3d: true, heightScaleMilli: 2000, centreHeightMm: 100 };
    const rising = viewBetween(VIEW, raised, 0.25);
    expect(rising).toMatchObject({ is3d: true, heightScaleMilli: 500, centreHeightMm: null });
    expect(viewBetween(raised, VIEW, 0.75)).toMatchObject({ is3d: true, heightScaleMilli: 500 });
    const higher = { ...raised, heightScaleMilli: 3000, centreHeightMm: 300 };
    expect(viewBetween(raised, higher, 0.5)).toMatchObject({
      heightScaleMilli: 2500,
      centreHeightMm: 200,
    });
  },
);
