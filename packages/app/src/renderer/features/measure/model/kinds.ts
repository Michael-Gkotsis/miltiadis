/**
 * What can be drawn on the map, and what the kinds have in common (ADR-0074).
 *
 * @remarks
 * Owns: the list of kinds and how each is put down: at one place, by two, or point by point.
 * Does not own: what a tap or a drag does (`tool-machine.ts`) or the form of a kind (`../lib/figures.ts`).
 * Runs in: Electron renderer, without the DOM.
 */

/** What measures: these say their figures on the map. */
export const MEASURE_KINDS = ['distance', 'bearing', 'area', 'rings', 'text'] as const;

/** What only draws; its figures are in the list. */
export const LINE_KINDS = ['line', 'freehand', 'arrow', 'corridor'] as const;
export const AREA_KINDS = [
  'closed',
  'free-area',
  'rectangle',
  'circle',
  'ellipse',
  'sector',
  'wide-arrow',
] as const;
export const PLACE_KINDS = ['marker', 'note'] as const;

/** `closed` is an area that is drawn and not measured. */
export type MeasureKind =
  | (typeof MEASURE_KINDS)[number]
  | (typeof LINE_KINDS)[number]
  | (typeof AREA_KINDS)[number]
  | (typeof PLACE_KINDS)[number];

type Kinds = ReadonlySet<MeasureKind | 'select'>;

const PATHS: Kinds = new Set(['distance', ...LINE_KINDS, 'wide-arrow']);
const EDGES: Kinds = new Set(['area', 'closed', 'free-area']);
const TWO_POINTS: Kinds = new Set(['bearing', 'rectangle', 'circle', 'ellipse', 'sector', 'note']);
const ONE_POINT: Kinds = new Set(['rings', 'text', 'marker']);
const STROKES: Kinds = new Set(['freehand', 'free-area']);

/** Runs through its points, leg by leg, and can be curved, branch off and follow roads. */
export const isPath = (kind: MeasureKind | 'select'): boolean => PATHS.has(kind);
/** Its points are the corners of an area. */
export const isEdge = (kind: MeasureKind | 'select'): boolean => EDGES.has(kind);
/** Whole with its second point. */
export const isOfTwo = (kind: MeasureKind | 'select'): boolean => TWO_POINTS.has(kind);
/** Put down whole, at one place. */
export const isOfOne = (kind: MeasureKind | 'select'): boolean => ONE_POINT.has(kind);
/** A drag draws it as the hand goes. */
export const isStroke = (kind: MeasureKind | 'select'): boolean => STROKES.has(kind);
/** Covers ground, and so can be filled. */
export const hasFill = (kind: MeasureKind): boolean =>
  isEdge(kind) || kind === 'corridor' || AREA_KINDS.some((each) => each === kind);
/** Is words before anything else. */
export const isWords = (kind: MeasureKind | 'select'): boolean =>
  kind === 'text' || kind === 'note';
