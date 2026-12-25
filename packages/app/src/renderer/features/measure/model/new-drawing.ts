/**
 * What a new drawing is like: where it runs, how it looks and what it says (M1 plan 8, ADR-0074).
 *
 * @remarks
 * Owns: how the last drawing of a kind, or a type of the planner's own, shapes the next.
 * Does not own: the list it goes into (`drawings.ts`) or when it is finished (`drafting.ts`).
 * Runs in: Electron renderer, without the DOM.
 */
import type { Geodetic } from '@miltiadis/domain';
import type { ViewState } from '@/shared/map-adapter/index.ts';
import type { Line } from '../lib/course.ts';
import { madeOf } from '../lib/figures.ts';
import { simplified } from '../lib/stroke.ts';
import { openGroup } from './in-groups.ts';
import { isEdge, isPath, isStroke, isWords, MEASURE_KINDS, type MeasureKind } from './kinds.ts';
import { firstLookOf } from './look.ts';
import type { MeasureState } from './measure-state.ts';
import {
  FIGURE_STYLE,
  FIRST_MARKER,
  TEXT_STYLE,
  type LabelStyle,
  type LineShape,
  type Measurement,
  type Ring,
} from './measurement.ts';
import { ofType } from './own-types.ts';
import { MAX_POINTS } from './tool-machine.ts';

/** How a new drawing of `tool` runs: what a hand drew is one smooth curve. */
function shapeOfNew(tool: MeasureKind | 'select', next: LineShape): LineShape {
  if (isStroke(tool)) return 'curved';
  return isPath(tool) || (isEdge(tool) && next === 'curved') ? next : 'straight';
}

const firstLabelStyle = (kind: MeasureKind): LabelStyle => {
  if (isWords(kind)) return TEXT_STYLE;
  return kind === 'corridor' ? { ...FIGURE_STYLE, place: 'middle' } : FIGURE_STYLE;
};

/** What a stroke may leave out: what is closer than this to its line is not seen on the screen. */
const STROKE_PX = 1.5;

/** Where and how large something new is, beside what the last of its kind says. */
interface MadeFrom {
  readonly id: number;
  readonly points: readonly Geodetic[];
  readonly view: Pick<ViewState, 'bearingDeg' | 'metresPerPixel'>;
}

/**
 * A new drawing of `kind` through `points`: also what is shown while it is drawn. It looks like the last
 * one of its kind that was drawn.
 */
export function newDrawing(
  {
    committed,
    nextShape,
    nextRings,
    draftWays,
    ownTypes,
    nextTypeId,
    groups,
    nextGroupId,
  }: MeasureState,
  kind: MeasureKind,
  { id, points, view }: MadeFrom,
): Measurement {
  // What is of a type looks like its type; the next plain one does not.
  const last = committed.findLast((each) => each.kind === kind && each.typeId === null);
  const isMeasure = MEASURE_KINDS.some((each) => each === kind);
  const isLong = isStroke(kind) && points.length > 2;
  const drawn = isLong ? simplified(points, STROKE_PX * view.metresPerPixel, MAX_POINTS) : points;
  const { points: places, extent } = madeOf(kind, drawn, view.bearingDeg);
  const type = ownTypes.find((each) => each.id === nextTypeId && each.kind === kind);
  const { marker = FIRST_MARKER } = last ?? {};
  const made: Measurement = {
    id,
    kind,
    label: '',
    // The next one looks like the last one; the label of a measurement is its figures and stays plain.
    labelStyle:
      isMeasure && kind !== 'text' ? FIGURE_STYLE : (last?.labelStyle ?? firstLabelStyle(kind)),
    paint: isMeasure ? null : (last?.paint ?? 'black'),
    look: isMeasure ? firstLookOf(kind) : (last?.look ?? firstLookOf(kind)),
    hasFigures: isMeasure || kind === 'corridor' || kind === 'sector',
    extent,
    marker:
      kind === 'marker' && marker !== null
        ? {
            ...marker,
            number: 1 + Math.max(0, ...committed.map((each) => each.marker?.number ?? 0)),
          }
        : null,
    points: places,
    branches: [],
    shape: shapeOfNew(kind, nextShape),
    bends: [],
    ways: draftWays,
    rings: kind === 'rings' ? nextRings : [],
    groupId: openGroup(groups, nextGroupId),
    typeId: null,
    isLocked: false,
  };
  return type === undefined ? made : ofType(made, type);
}

/** The distance that is being drawn, up to its last point. */
export const draftLineOf = ({ draft, nextShape, draftWays }: MeasureState): Line => ({
  kind: draft.tool === 'select' ? 'distance' : draft.tool,
  points: draft.points,
  branches: [],
  bends: [],
  shape: shapeOfNew(draft.tool, nextShape),
  ways: draftWays,
});

/** The radius that a ring is added with beyond the others, and the look of a new one. */
const ringOf = (radiusM: number): Ring => ({ radiusM, paint: null, label: '' });

/** The rings of `radiiM`, each with the look that the ring in its place has in `rings`. */
export const withRadii = (rings: readonly Ring[], radiiM: readonly number[]): Ring[] =>
  radiiM.map((radiusM, i) => ({ ...(rings[i] ?? ringOf(radiusM)), radiusM }));
