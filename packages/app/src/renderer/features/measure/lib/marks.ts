/**
 * The marks at the ends of a line and along it, as shapes on the ground (ADR-0074).
 *
 * @remarks
 * Owns: their form and size, and how much shorter the line is where a head stands on its end.
 * Does not own: the look they belong to (`../model/look.ts`) or the features of the map (`features.ts`).
 * Runs in: Electron renderer, without the DOM.
 *
 * A mark is a shape on the ground and not a symbol of the map: so it lies on a slope in 3D as its line
 * does. Its size is chosen in pixels and turned into metres at the scale of the view, so it is worked out
 * again when the zoom has changed.
 *
 * It is worked out on flat ground, which over the length of a mark is exact enough to be seen as such.
 */
import type { Geodetic } from '@miltiadis/domain';
import type { End, Look } from '../model/look.ts';

type Places = readonly Geodetic[];

/** East and north, in metres. */
type Vector = readonly [number, number];

const METRES_PER_DEGREE = 111_320;
/** Pixels between two arrows along a line, and more of them than are told apart. */
const ARROW_EVERY_PX = 64;
const MOST_ARROWS = 1_000;
/** Of a short line a head takes no more than this share. */
const MOST_SHARE = 0.4;

export interface Marks {
  /** The line without what its heads cover. */
  readonly line: Places;
  /** Closed shapes that are filled. */
  readonly filled: readonly Places[];
  /** Lines of the width of the line itself. */
  readonly open: readonly Places[];
}

/** UNITS: pixels. The length of an arrow head on a line of `widthPx`. */
export const headPx = (widthPx: number): number => 9 + 3 * widthPx;

const eastOf = ({ latDeg }: Geodetic): number =>
  METRES_PER_DEGREE * Math.cos((latDeg * Math.PI) / 180);

const vector = (a: Geodetic, b: Geodetic): Vector => [
  (b.lonDeg - a.lonDeg) * eastOf(a),
  (b.latDeg - a.latDeg) * METRES_PER_DEGREE,
];

/** The place `along` metres from `at` in the direction `way`, and `aside` metres to the right of it. */
function stepped(at: Geodetic, [east, north]: Vector, along: number, aside = 0): Geodetic {
  return {
    latDeg: at.latDeg + (north * along - east * aside) / METRES_PER_DEGREE,
    lonDeg: at.lonDeg + (east * along + north * aside) / eastOf(at),
  };
}

/** The length of each step of `course`, in metres. */
const stepsOf = (course: Places): readonly number[] =>
  course.slice(1).map((b, i) => Math.hypot(...vector(course[i] ?? b, b)));

/** `course` from the place that lies `metres` along it, which is its new start. */
function without(course: Places, steps: readonly number[], metres: number): Places {
  let left = metres;
  for (const [i, step] of steps.entries()) {
    const [a, b] = [course[i], course[i + 1]];
    if (a === undefined || b === undefined) break;
    if (step > left) {
      const share = left / step;
      const at = {
        latDeg: a.latDeg + (b.latDeg - a.latDeg) * share,
        lonDeg: a.lonDeg + (b.lonDeg - a.lonDeg) * share,
      };
      return [at, ...course.slice(i + 1)];
    }
    left -= step;
  }
  return course.slice(-1);
}

/** The first `share` of the length of `course`, 0 to 1. */
export function cutAt(course: Places, share: number): Places {
  if (share >= 1) return course;
  const steps = stepsOf(course);
  const whole = steps.reduce((sum, step) => sum + step, 0);
  const back = without(course.toReversed(), steps.toReversed(), whole * (1 - share));
  return back.toReversed();
}

/** What lies between the shares `from` and `to` of the length of `course`, 0 to 1 from its start. */
export function partOf(course: Places, from: number, to: number): Places {
  if (from >= to) return [];
  const upTo = cutAt(course, to);
  if (from <= 0) return upTo;
  const steps = stepsOf(upTo);
  const whole = steps.reduce((sum, step) => sum + step, 0);
  return without(upTo, steps, (whole * from) / to);
}

/** The direction from `a` to `b` with a length of one. */
function wayOf(a: Geodetic, b: Geodetic): Vector {
  const [east, north] = vector(a, b);
  const length = Math.hypot(east, north);
  return length === 0 ? [0, 1] : [east / length, north / length];
}

/** The head with its tip at `tip`, pointing along `way`. */
const headOf = (tip: Geodetic, way: Vector, length: number): Places => {
  const wing = length * 0.45;
  return [tip, stepped(tip, way, -length, wing), stepped(tip, way, -length, -wing), tip];
};

const DOT_CORNERS = 20;

const discOf = (centre: Geodetic, radius: number): Places =>
  Array.from({ length: DOT_CORNERS + 1 }, (_, i) => {
    const angle = (2 * Math.PI * (i % DOT_CORNERS)) / DOT_CORNERS;
    return stepped(centre, [0, 1], radius * Math.cos(angle), radius * Math.sin(angle));
  });

/** What `end` puts at the start of `course`, and the course that is left. */
function atStart(course: Places, end: End, length: number, widthM: number): Marks {
  const [tip] = course;
  const steps = stepsOf(course);
  if (tip === undefined || end === 'none') return { line: course, filled: [], open: [] };
  // The head turns with the part of the line that it covers, not with a last short step of a curve.
  const cut = without(course, steps, length);
  const back = cut[0] ?? tip;
  const way = wayOf(back, tip);
  if (end === 'arrow') return { line: cut, filled: [headOf(tip, way, length)], open: [] };
  if (end === 'dot') {
    return { line: course, filled: [discOf(tip, length * 0.36)], open: [] };
  }
  const wing = length * 0.5;
  if (end === 'bar') {
    return {
      line: course,
      filled: [],
      open: [[stepped(tip, way, 0, wing), stepped(tip, way, 0, -wing)]],
    };
  }
  const point = stepped(tip, way, -widthM / 2);
  const wings = [wing, -wing].map((aside) => stepped(tip, way, -length * 0.85, aside));
  return {
    line: without(course, steps, widthM / 2),
    filled: [],
    open: [[wings[0] ?? point, point, wings[1] ?? point]],
  };
}

/** The arrows along `course`, at even distances and none on an end. */
function arrowsAlong(course: Places, length: number, metresPerPx: number): readonly Places[] {
  const steps = stepsOf(course);
  const whole = steps.reduce((sum, step) => sum + step, 0);
  const count = Math.min(MOST_ARROWS, Math.floor(whole / (ARROW_EVERY_PX * metresPerPx)));
  const arrows: Places[] = [];
  let i = 0;
  let passed = 0;
  for (let k = 1; k <= count; k += 1) {
    const at = (whole * k) / (count + 1);
    while (i < steps.length - 1 && passed + (steps[i] ?? 0) < at) {
      passed += steps[i] ?? 0;
      i += 1;
    }
    const [a, b] = [course[i], course[i + 1]];
    if (a === undefined || b === undefined) break;
    const way = wayOf(a, b);
    arrows.push(headOf(stepped(a, way, at - passed + length / 2), way, length));
  }
  return arrows;
}

/** The marks of `look` on `course`, at `metresPerPx` metres of ground to a pixel. */
export function marksOf(course: Places, look: Look, metresPerPx: number): Marks {
  const { line, start, end, widthPx } = look;
  if (line !== 'arrows' && start === 'none' && end === 'none') {
    return { line: course, filled: [], open: [] };
  }
  const whole = stepsOf(course).reduce((sum, step) => sum + step, 0);
  const length = Math.min(whole * MOST_SHARE, headPx(widthPx) * metresPerPx);
  if (length === 0) return { line: course, filled: [], open: [] };
  const widthM = widthPx * metresPerPx;
  const first = atStart(course, start, length, widthM);
  const last = atStart(first.line.toReversed(), end, length, widthM);
  const along = line === 'arrows' ? arrowsAlong(course, length, metresPerPx) : [];
  return {
    line: last.line.toReversed(),
    filled: [...first.filled, ...last.filled, ...along],
    open: [...first.open, ...last.open],
  };
}
