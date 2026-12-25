/**
 * The drawings as things that a video can show (M2 plan 1.11, T106).
 *
 * @remarks
 * Owns: what each drawing is to the studio: its name, how it is drawn, which part of a line it stands on; and
 * the places along a line that a view follows.
 * Does not own: videos (`features/studio`) or a drawing at a moment (`../lib/at-moment.ts`).
 * Runs in: Electron renderer, without the DOM.
 */
import { geodesicInverse, type Geodetic } from '@miltiadis/domain';
import type { i18n as I18n } from 'i18next';
import { coursePaths } from '../lib/course.ts';
import { cutAt } from '../lib/marks.ts';
import { PALETTE } from '../lib/paints.ts';
import { nameOf } from '../lib/readout.ts';
import { isOff } from './in-groups.ts';
import { isEdge, isPath, isWords, type MeasureKind } from './kinds.ts';
import type { MeasureSession } from './measure-session.ts';
import type { Measurement } from './measurement.ts';

export interface DrawnThing {
  readonly of: 'drawing';
  readonly id: number;
  readonly name: string;
  readonly kind: MeasureKind;
  /** `line` is drawn along, `area` has an edge and a fill, `rings` grow, `place` stands on one spot. */
  readonly sort: 'line' | 'area' | 'rings' | 'place';
  /** What it is painted with, as CSS takes it. */
  readonly color: string;
  /** Of range rings, how many there are. */
  readonly rings: number;
  readonly hasFill: boolean;
  readonly hasLabel: boolean;
  /** The drawn line that it stands on, and how far along it, 0 to 1; null for none. */
  readonly on: { readonly id: number; readonly share: number } | null;
}

type Session = Pick<MeasureSession, 'store'>;

function sortOf({ kind }: Measurement): DrawnThing['sort'] {
  if (kind === 'rings') return 'rings';
  if (isWords(kind) || kind === 'marker') return 'place';
  return isPath(kind) && !isEdge(kind) ? 'line' : 'area';
}

function colorOf({ kind, paint, rings: [ring] }: Measurement): string {
  const own = kind === 'rings' ? (ring?.paint ?? null) : paint;
  if (own !== null) return PALETTE.paints[own];
  return kind === 'rings' ? PALETTE.ring : PALETTE.plain;
}

/** Off a line by less than this part of its length, a place is meant to be on it. */
const NEAR_SHARE = 0.01;
/** Points of a course that are looked at; a line drawn by hand has thousands. */
const MOST_LOOKED_AT = 200;

/** Where `place` stands on `course`, if it does. */
function shareOn(course: readonly Geodetic[], place: Geodetic): number | null {
  const metres = (a: Geodetic, b: Geodetic): number => {
    const line = geodesicInverse(a, b);
    return line.ok ? line.value.distanceM : Number.POSITIVE_INFINITY;
  };
  const steps = Array.from({ length: MOST_LOOKED_AT + 1 }, (_, i) => i / MOST_LOOKED_AT);
  const places = steps.map((share) => cutAt(course, share).at(-1) ?? place);
  const lengthM = places.slice(1).reduce((sum, to, i) => sum + metres(places[i] ?? to, to), 0);
  const [nearest, best] = places.reduce<readonly [number, number]>(
    ([least, at], each, i) => {
      const m = metres(place, each);
      return m < least ? [m, steps[i] ?? 0] : [least, at];
    },
    [Number.POSITIVE_INFINITY, 0],
  );
  return nearest <= NEAR_SHARE * lengthM ? best : null;
}

/** Every drawing that is on the map, in the order in which they were drawn. */
export function drawnThings({ store }: Session, i18n: I18n): readonly DrawnThing[] {
  const t = i18n.getFixedT(null, 'measure');
  const state = store.getState();
  const shown = state.committed.filter((each) => !isOff(state, each));
  const lines = shown
    .filter((each) => sortOf(each) === 'line')
    .map((each) => ({ id: each.id, course: coursePaths(each)[0] ?? [] }));
  return shown.map((each) => {
    const sort = sortOf(each);
    const [place] = each.points;
    const on =
      sort !== 'place' || place === undefined
        ? undefined
        : lines
            .map(({ id, course }) => ({ id, share: shareOn(course, place) }))
            .find((found): found is { id: number; share: number } => found.share !== null);
    return {
      of: 'drawing',
      id: each.id,
      name: nameOf({ t }, each),
      kind: each.kind,
      sort,
      color: colorOf(each),
      rings: each.rings.length,
      hasFill: each.look.fill !== 'none',
      hasLabel: each.label !== '' || each.hasFigures,
      on: on ?? null,
    };
  });
}

/** The place at `share` of the length of the line `id`, 0 to 1; null for no such line. */
export function placeOnLine({ store }: Session, id: number, share: number): Geodetic | null {
  const line = store.getState().committed.find((each) => each.id === id);
  const [course] = line === undefined ? [] : coursePaths(line);
  return (course && cutAt(course, share).at(-1)) ?? null;
}
