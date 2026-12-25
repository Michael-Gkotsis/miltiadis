/**
 * The steps in which things first appear in a video (M2 plan 1.11, T105).
 *
 * @remarks
 * Owns: how each sort of thing comes, for how long, and the order that "Make from all drawings" gives.
 * Does not own: putting the steps into a video (`../model/videos.ts`).
 * Runs in: every runtime. No DOM.
 */
import { WHOLE_SHARE, type SavedStep } from '@miltiadis/domain';

export type NewStep = Omit<SavedStep, 'id'>;

/** Something on the map that a video can show, as the tool that drew it describes it. */
export interface SceneThing {
  readonly of: 'drawing' | 'kept';
  readonly id: number;
  /** `line` is drawn along, `area` has its edge drawn before its fill, `rings` grow, `place` fades in. */
  readonly sort: 'line' | 'area' | 'rings' | 'place';
  /** Of range rings, how many there are. */
  readonly rings: number;
  readonly hasFill: boolean;
  readonly hasLabel: boolean;
  /** The line that it stands on, and how far along, 0 to 1: it appears as the line comes to it. */
  readonly on: { readonly id: number; readonly share: number } | null;
}

/** What is seen before the first thing appears, and after the last one has. */
const PAUSE_MS = 500;
const END_MS = 2000;
const LINE_MS = 3000;
const SHORT_MS = 500;
const RING_MS = 800;
const SPREAD_MS = 1500;

/** A thing that fades in. */
export const STEP: Omit<NewStep, 'thing' | 'startMs'> = {
  kind: 'appears',
  lengthMs: SHORT_MS,
  pace: 'eased',
  way: 'fade',
  fromShare: 0,
  toShare: WHOLE_SHARE,
  isBackwards: false,
  hasRest: false,
  hasLength: false,
  change: null,
  view: null,
  follows: null,
};

/** The steps in which one thing appears, from `startMs` on. */
export function stepsOf(thing: SceneThing, startMs: number): readonly NewStep[] {
  const { of, id, sort, rings, hasFill, hasLabel } = thing;
  if (of === 'kept') {
    const isAlong = sort === 'line';
    return [
      {
        ...STEP,
        thing: { of, id },
        startMs,
        way: isAlong ? 'along' : 'grow',
        lengthMs: isAlong ? LINE_MS : SPREAD_MS,
      },
    ];
  }
  const part = (name: 'all' | 'line' | 'fill' | 'label'): NewStep['thing'] => ({
    of,
    id,
    part: name,
    ring: null,
  });
  // At one speed, so that what stands on a line can appear as the line comes to it.
  const along = { way: 'along', lengthMs: LINE_MS, pace: 'even' } as const;
  switch (sort) {
    case 'place':
      return [{ ...STEP, thing: part('all'), startMs }];
    case 'line':
      return [
        { ...STEP, ...along, thing: part('line'), startMs },
        ...(hasLabel ? [{ ...STEP, thing: part('label'), startMs: startMs + LINE_MS }] : []),
      ];
    case 'area':
      return [
        { ...STEP, ...along, thing: part('line'), startMs },
        ...(hasFill ? [{ ...STEP, thing: part('fill'), startMs: startMs + LINE_MS }] : []),
        ...(hasLabel ? [{ ...STEP, thing: part('label'), startMs: startMs + LINE_MS }] : []),
      ];
    case 'rings':
      return Array.from({ length: rings }, (_, ring) => ({
        ...STEP,
        thing: { of, id, part: 'ring', ring },
        way: 'grow',
        lengthMs: RING_MS,
        startMs: startMs + ring * RING_MS,
      }));
  }
}

export const endOf = ({ startMs, lengthMs }: Pick<SavedStep, 'startMs' | 'lengthMs'>): number =>
  startMs + lengthMs;

/** The steps in which `things` appear one after the other, and how long a video of them is. */
export function stepsOfAll(things: readonly SceneThing[]): {
  readonly steps: readonly NewStep[];
  /** UNITS: milliseconds. */
  readonly lengthMs: number;
} {
  const lines = new Set(things.filter(({ sort }) => sort === 'line').map(({ id }) => id));
  const isOnLine = ({ on }: SceneThing): boolean => on !== null && lines.has(on.id);
  /** When each line begins. */
  const begins = new Map<number, number>();
  let at = PAUSE_MS;
  const inTurn = things
    .filter((thing) => !isOnLine(thing))
    .flatMap((thing) => {
      const made = stepsOf(thing, at);
      if (thing.of === 'drawing') begins.set(thing.id, at);
      at = Math.max(at, ...made.map(endOf));
      return made;
    });
  const onLines = things.filter(isOnLine).flatMap((thing) => {
    const { id = 0, share = 0 } = thing.on ?? {};
    return stepsOf(thing, (begins.get(id) ?? 0) + share * LINE_MS);
  });
  const steps = [...inTurn, ...onLines];
  at = Math.max(at, ...onLines.map(endOf));
  return { steps, lengthMs: at + END_MS };
}
