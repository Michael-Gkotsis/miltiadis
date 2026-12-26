import type { SavedStep } from '@miltiadis/domain';
import { expect, test } from 'vitest';
import { momentOf, type Moment } from '@/entities/moment/index.ts';
import type { ShareOf } from '@/shared/map-adapter/index.ts';
import { featuresOf } from '../lib/overlay.ts';
import type { LineAnswer } from './answers.ts';
import type { Kept } from './kept.ts';
import { drawnAt, profileAt, shareAt, SLOPES_THING, type ToolsOnMap } from './things-on-map.ts';

const A = { latDeg: 40, lonDeg: 22 };
const B = { latDeg: 40, lonDeg: 23 };
/** A line of 1 km with something in the way at 400 m. */
const BLOCKED = {
  kind: 'sight',
  section: { lengthMm: 1_000_000 },
  sight: { class: 'hidden', firstBlockDistMm: 400_000 },
  blockedAt: { latDeg: 40, lonDeg: 22.4 },
} as unknown as LineAnswer;

const kept = (id: number, to: Partial<Kept>): Kept => ({
  id,
  kind: 'sight',
  number: id,
  label: '',
  names: { a: '', b: '' },
  a: A,
  b: B,
  observerMm: 2000,
  targetMm: 1000,
  radiusM: 800,
  groupId: null,
  isHidden: false,
  isAway: false,
  isLeftOut: false,
  line: null,
  counts: null,
  problem: null,
  ...to,
});
const STATE: ToolsOnMap = {
  places: { line: null, observer: null, held: null, drag: null },
  loose: null,
  line: null,
  kept: [
    kept(1, { line: BLOCKED, label: 'To the hill' }),
    kept(2, { kind: 'view', b: null }),
    kept(3, { line: BLOCKED }),
    kept(4, { kind: 'view', b: null }),
  ],
  openLine: null,
  openView: 4,
};
const step = (id: number, to: Partial<SavedStep>): SavedStep => ({
  id,
  thing: { of: 'kept', id },
  kind: 'appears',
  startMs: 0,
  lengthMs: 1000,
  pace: 'even',
  way: 'along',
  fromShare: 0,
  toShare: 65_536,
  isBackwards: false,
  hasRest: false,
  hasLength: true,
  change: null,
  view: null,
  follows: null,
  ...to,
});
const NO_CHANGE: NonNullable<SavedStep['change']> = {
  paint: null,
  line: null,
  widthPx: null,
  fill: null,
  strengthPct: null,
  text: null,
  sizePx: null,
  radiusMm: null,
  place: null,
};
/** Nothing turns to another target here. */
const STILL = { lineTo: () => ({ b: B, answer: null }) };
const at = (ms: number, steps: readonly SavedStep[]): Moment =>
  momentOf({ view: {} as Moment['view'], steps: [...steps] }, ms);

test(
  'a kept line fills up and says how far it is, turns where it is blocked, and has its end and its label once it is whole',
  { tags: ['hot:view'] },
  () => {
    const shown = (ms: number) => {
      const drawn = drawnAt(
        STATE,
        { observer: 'Eye' },
        at(ms, [step(1, {})]),
        (mm) => `${String(mm / 1000)} m`,
        STILL,
      );
      return featuresOf(drawn).features.map(({ geometry: { coordinates }, properties }) => [
        properties['name'] ?? properties['label'] ?? properties['part'] ?? properties['role'],
        coordinates,
      ]);
    };
    const [a, blocked, b] = [22, 22.4, 23].map((lon) => [lon, 40]);
    // The third one has no step, so it is not in the video.
    expect(shown(0)).toEqual([]);
    expect(shown(250)).toEqual([
      ['open', [a, [22.25, 40]]],
      ['250 m', [22.25, 40]],
      ['A', a],
    ]);
    expect(shown(750)).toEqual([
      ['open', [a, blocked]],
      ['blocked', [blocked, [expect.closeTo(22.75), 40]]],
      ['mark', blocked],
      ['750 m', [expect.closeTo(22.75), 40]],
      ['A', a],
    ]);
    expect(shown(1000)).toEqual([
      ['open', [a, blocked]],
      ['blocked', [blocked, b]],
      ['mark', blocked],
      ['To the hill', [a, b]],
      ['B', b],
      ['A', a],
    ]);
  },
);

test(
  'the colours of a view and of slopes follow their steps, and a view of no step is not there',
  { tags: ['hot:view'] },
  () => {
    const halfway = at(500, [step(2, { way: 'fade' })]);
    const rasters = [
      'kept-2-0',
      'kept-2-1',
      'kept-4-0',
      'view',
      'view-1',
      'overview',
      'slope/abc/3/1/2',
    ];
    const opacities = (shareOf: ShareOf) => rasters.map((id) => shareOf(id).opacity);
    expect(opacities(shareAt(STATE, halfway))).toEqual([0.5, 0.5, 0, 0, 0, 0, 1]);
    const isOpen = { ...STATE, openView: 2 };
    expect(opacities(shareAt(isOpen, halfway))).toEqual([0.5, 0.5, 0, 0.5, 0.5, 0, 1]);
    // One that spreads out is there as far as a quarter of its 800 m.
    const spreading = shareAt(STATE, at(250, [step(2, { way: 'grow' })]));
    expect(spreading('kept-2-1')).toEqual({ opacity: 1, reachMm: 200_000 });
    // Halfway to 40 % of its strength, and to a target of 3 m in place of 1 m.
    const change = { ...NO_CHANGE, strengthPct: 40, targetMm: 3000 };
    const changing = [
      step(2, { way: 'fade', lengthMs: 0 }),
      step(9, { thing: { of: 'kept', id: 2 }, kind: 'changes', way: 'fade', change }),
      step(5, { thing: SLOPES_THING, way: 'fade', startMs: 250 }),
    ];
    const shares = shareAt(STATE, at(500, changing));
    expect(shares('kept-2-0')).toEqual({ opacity: 0.7, reachMm: null, targetMm: 2000 });
    expect(shares('slope/abc/3/1/2').opacity).toBe(0.25);
  },
);

test(
  'the profile beside the map is the last kept one that is there, and knows where its line runs',
  { tags: ['hot:view'] },
  () => {
    const over = (groundMm: readonly (number | null)[]) =>
      ({ kind: 'profile', section: { lengthMm: 1_000_000, groundMm } }) as unknown as LineAnswer;
    const profile = (id: number, line: LineAnswer | null, to: Partial<Kept> = {}): Kept =>
      kept(id, { kind: 'profile', line, ...to });
    const state = {
      ...STATE,
      kept: [
        profile(1, over([1000, 2000])),
        profile(2, over([3000, 4000])),
        profile(3, null),
        profile(4, over([null, null])),
        profile(5, over([5000, 6000]), { isAway: true }),
        profile(6, over([7000, 8000])),
        kept(7, { line: BLOCKED }),
      ],
    };
    const words = { observer: 'Eye', numbered: (_: unknown, number: number) => String(number) };
    const shown = (ms: number, second: Partial<SavedStep>) => {
      const steps = [1, 3, 4, 5, 7].map((id) => step(id, { lengthMs: 0 }));
      const { name, from, to, tip } =
        profileAt(state, words, at(ms, [...steps, step(2, second)]), STILL) ?? {};
      return [name, from, to, tip];
    };
    // Nothing of the second is there yet; the sixth has no step.
    expect(shown(0, {})).toEqual(['1', 0, 1, null]);
    const part = { fromShare: 16_384, toShare: 49_152 };
    expect(shown(500, part)).toEqual(['2', 0.25, 0.5, 0.5]);
    expect(shown(500, { ...part, isBackwards: true })).toEqual(['2', 0.5, 0.75, 0.5]);
    expect(shown(1000, part)).toEqual(['2', 0.25, 0.75, null]);
  },
);
