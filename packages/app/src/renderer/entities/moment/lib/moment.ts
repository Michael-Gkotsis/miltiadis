/**
 * What a video shows at one moment (M2 plan 1.11, T105; ADR-0080).
 *
 * @remarks
 * Owns: `momentOf`: how much of each thing is there, what its changes have made of it, and where the map is
 * seen from; and how two views blend.
 * Does not own: the shares of a step (`@miltiadis/domain`, `studio/timeline.ts`) or painting a thing at a
 * share (the tool that draws it).
 * Runs in: Electron renderer, without the DOM.
 *
 * INVARIANT: a moment depends on the video and the time alone, never on the moment shown before, so that a
 * video can be played from anywhere and what is played is what is saved.
 */
import {
  savedPlace,
  timelineStateAt,
  WHOLE_SHARE,
  type BegunStep,
  type Geodetic,
  type SavedMapView,
  type SavedStep,
  type SavedVideo,
} from '@miltiadis/domain';

/** How much of a thing, or of a part of it, is there. UNITS: 0 to 1. */
export interface Shown {
  readonly opacity: number;
  /** The part of a line that is there, of its length. */
  readonly from: number;
  readonly to: number;
  /** Where along its length a line has come to, while it runs; null when it stands. */
  readonly tip: number | null;
  /** Whether the rest of the line is shown faintly, and the length so far at its tip. */
  readonly hasRest: boolean;
  readonly hasLength: boolean;
  /** How far a ring has grown, of its radius. */
  readonly grown: number;
  /** How many of the letters are there. */
  readonly letters: number;
  /** The changes that have begun, in the order in which they lie over one another. */
  readonly changes: readonly BegunStep<SavedStep>[];
}

export type DrawingPart = Extract<SavedStep['thing'], { of: 'drawing' }>['part'];

export interface Moment {
  readonly view: SavedMapView;
  /**
   * What the steps say of a drawing or a part of it, by `keyOf`. A part without a step is there whole, but a
   * drawing without any is not in the video (`isIn`).
   */
  readonly shown: ReadonlyMap<string, Shown>;
}

/** What the steps of `moment` say of `thing`; all of it without a moment or a step. */
export const shownOf = (moment: Moment | null, thing: SavedStep['thing']): Shown =>
  moment?.shown.get(keyOf(thing)) ?? WHOLE;

/** Whether any step of the video is of the drawing `id`; one that has none is not shown. */
export const isIn = ({ shown }: Moment, id: number): boolean =>
  [...shown.keys()].some((key) => key.startsWith(`drawing/${String(id)}/`));

const isSameShown = (a: Shown, b: Shown | undefined): boolean =>
  a.opacity === b?.opacity &&
  a.from === b.from &&
  a.to === b.to &&
  a.tip === b.tip &&
  a.hasRest === b.hasRest &&
  a.hasLength === b.hasLength &&
  a.grown === b.grown &&
  a.letters === b.letters &&
  a.changes.length === b.changes.length &&
  a.changes.every(
    ({ step, share }, i) => step === b.changes[i]?.step && share === b.changes[i].share,
  );

/** Whether everything but the view is as it was, so that nothing needs to be painted again. */
export function isSameOnMap(a: Moment | null, b: Moment | null): boolean {
  if (a === null || b === null) return a === b;
  return (
    a.shown.size === b.shown.size &&
    [...a.shown].every(([key, shown]) => isSameShown(shown, b.shown.get(key)))
  );
}

/** One name for each thing that steps can be of. */
export function keyOf(thing: SavedStep['thing']): string {
  switch (thing.of) {
    case 'drawing':
      return thing.ring === null
        ? `drawing/${String(thing.id)}/${thing.part}`
        : `drawing/${String(thing.id)}/ring/${String(thing.ring)}`;
    case 'kept':
    case 'words':
      return `${thing.of}/${String(thing.id)}`;
    case 'layer':
      return `layer/${thing.layer}`;
    case 'view':
      return 'view';
  }
}

/** All of a thing, as it is without a step. */
export const WHOLE: Shown = {
  opacity: 1,
  from: 0,
  to: 1,
  tip: null,
  hasRest: false,
  hasLength: false,
  grown: 1,
  letters: 1,
  changes: [],
};

/** The step that a line goes on from: the one before, if it ended where this one begins. */
function startOfLine(steps: readonly SavedStep[], step: SavedStep): number {
  const before = steps
    .filter(
      (each) =>
        each !== step &&
        each.kind === 'appears' &&
        each.way === 'along' &&
        each.isBackwards === step.isBackwards &&
        each.toShare === step.fromShare &&
        each.fromShare < step.fromShare &&
        each.startMs <= step.startMs,
    )
    .at(-1);
  return before === undefined ? step.fromShare : startOfLine(steps, before);
}

function shownAt(steps: readonly SavedStep[], atMs: number): Shown {
  const { presence, by, changes } = timelineStateAt(steps, atMs);
  const done = presence / WHOLE_SHARE;
  const all = { ...WHOLE, changes };
  if (by === null) return { ...all, opacity: done };
  switch (by.way) {
    case 'fade':
      return { ...all, opacity: done };
    case 'grow':
      return { ...all, opacity: done > 0 ? 1 : 0, grown: done };
    case 'letters':
      return { ...all, opacity: done > 0 ? 1 : 0, letters: done };
    case 'along': {
      const { isBackwards } = by;
      const [from, to] = [by.fromShare / WHOLE_SHARE, by.toShare / WHOLE_SHARE];
      const come = (to - from) * done;
      const opacity = done > 0 ? 1 : 0;
      const isUnderWay = done > 0 && done < 1;
      if (by.kind === 'leaves') {
        // Back the way it came, or from its start on.
        const tip = isBackwards ? to - come : from + come;
        const line = { ...all, opacity, tip: isUnderWay ? tip : null };
        return isBackwards ? { ...line, from: tip, to } : { ...line, from, to: tip };
      }
      const start = startOfLine(steps, by) / WHOLE_SHARE;
      const isRunning = done < 1;
      const tip = isBackwards ? 1 - from - come : from + come;
      const line = {
        ...all,
        // One that goes on is there up to where it had come.
        opacity: start < from ? 1 : opacity,
        tip: isUnderWay ? tip : null,
        hasRest: by.hasRest && isRunning,
        hasLength: by.hasLength && isRunning,
      };
      return isBackwards
        ? { ...line, from: tip, to: 1 - start }
        : { ...line, from: start, to: tip };
    }
  }
}

const E8 = 1e8;
const TURN = 360_000;
const mix = (a: number, b: number, share: number): number => a + (b - a) * share;
const mercatorOf = (latDeg: number): number =>
  Math.log(Math.tan(Math.PI / 4 + (latDeg * Math.PI) / 360));
const latitudeOf = (y: number): number => ((Math.atan(Math.exp(y)) - Math.PI / 4) * 360) / Math.PI;

/**
 * The view that is `share` of the way from `a` to `b`. The zoom goes evenly, and the centre so that what both
 * views share seems to grow out of one place; the map turns the shorter way. From flat to raised ground the
 * heights grow from none to those of the raised view.
 */
export function viewBetween(a: SavedMapView, b: SavedMapView, share: number): SavedMapView {
  if (share <= 0) return a;
  if (share >= 1) return b;
  const zoom = (b.zoomMilli - a.zoomMilli) / 1000;
  // Of the way on the ground, the part that is done when the zoom is at `share`.
  const way = Math.abs(zoom) < 1e-3 ? share : (1 - 2 ** (-zoom * share)) / (1 - 2 ** -zoom);
  const [from, to] = [mercatorOf(a.latE8 / E8), mercatorOf(b.latE8 / E8)];
  const turn = ((b.bearingMilliDeg - a.bearingMilliDeg + 1.5 * TURN) % TURN) - TURN / 2;
  const bearing = Math.round(a.bearingMilliDeg + turn * share);
  // Flat ground rises out of nothing, and sinks back into it.
  const [low, high] =
    a.is3d === b.is3d
      ? [a, b].map((view) => view.heightScaleMilli)
      : [a, b].map((view) => (view.is3d ? view.heightScaleMilli : 0));
  const known = a.centreHeightMm !== null && b.centreHeightMm !== null;
  return {
    latE8: Math.round(latitudeOf(mix(from, to, way)) * E8),
    lonE8: Math.round(mix(a.lonE8, b.lonE8, way)),
    zoomMilli: Math.round(mix(a.zoomMilli, b.zoomMilli, share)),
    bearingMilliDeg: ((bearing % TURN) + TURN) % TURN,
    pitchMilliDeg: Math.round(mix(a.pitchMilliDeg, b.pitchMilliDeg, share)),
    is3d: a.is3d || b.is3d,
    heightScaleMilli: Math.max(1, Math.round(mix(low ?? 0, high ?? 0, share))),
    centreHeightMm: known
      ? Math.round(mix(a.centreHeightMm ?? 0, b.centreHeightMm ?? 0, way))
      : null,
  };
}

/** The place at `share` of the length of a drawn line, 0 to 1; null where the line is gone. */
export type PlaceOn = (lineId: number, share: number) => Geodetic | null;

/** The part of a step that follows a line in which the view comes to the line. */
const JOINING = 0.15;

/** The view that a step of the view makes of `before`. */
function viewAfter(
  before: SavedMapView,
  { step, share: done }: BegunStep<SavedStep>,
  placeOn: PlaceOn,
): SavedMapView {
  if (step.view === null) return before;
  const share = done / WHOLE_SHARE;
  const way = viewBetween(before, step.view, share);
  if (step.follows === null) return way;
  const [from, to] = [step.fromShare / WHOLE_SHARE, step.toShare / WHOLE_SHARE];
  const run = mix(from, to, share);
  const place = placeOn(step.follows, step.isBackwards ? 1 - run : run);
  if (place === null) return way;
  const [latE8, lonE8] = savedPlace(place);
  const joined = Math.min(1, share / JOINING);
  const soft = joined * joined * (3 - 2 * joined);
  return {
    ...way,
    latE8: Math.round(mix(before.latE8, latE8, soft)),
    lonE8: Math.round(mix(before.lonE8, lonE8, soft)),
    // It goes up and down with the line.
    centreHeightMm: null,
  };
}

/** What `video` shows `atMs` milliseconds after its start; `placeOn` knows the lines that a view follows. */
export function momentOf(
  video: Pick<SavedVideo, 'view' | 'steps'>,
  atMs: number,
  placeOn: PlaceOn = () => null,
): Moment {
  const byThing = new Map<string, SavedStep[]>();
  for (const step of video.steps) {
    const key = keyOf(step.thing);
    const same = byThing.get(key);
    if (same === undefined) byThing.set(key, [step]);
    else same.push(step);
  }
  const views = timelineStateAt(byThing.get('view') ?? [], atMs).changes;
  byThing.delete('view');
  return {
    view: views.reduce((view, begun) => viewAfter(view, begun, placeOn), video.view),
    shown: new Map([...byThing].map(([key, steps]) => [key, shownAt(steps, atMs)])),
  };
}
