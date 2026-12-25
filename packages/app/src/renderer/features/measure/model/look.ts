/**
 * The look of a drawing: its line, its ends and what an area is filled with (ADR-0074).
 *
 * @remarks
 * Owns: the choices and the look that a new drawing of each kind has.
 * Does not own: how a look is painted (`../lib/drawn-look.ts`, `../lib/marks.ts`) or its colour, which is the
 * `paint` of the drawing.
 * Runs in: Electron renderer, without the DOM.
 */
import type { MeasureKind } from './kinds.ts';

/** How a line, or the edge of an area, is drawn. */
export const LINE_LOOKS = [
  'solid',
  'dashed',
  'dotted',
  'dash-dot',
  'dash-dot-dot',
  'double',
  'ticks',
  'arrows',
] as const;
export type LineLook = (typeof LINE_LOOKS)[number];

/** What stands at an end of a line; each end has its own. */
export const ENDS = ['none', 'arrow', 'open-arrow', 'dot', 'bar'] as const;
export type End = (typeof ENDS)[number];

export const FILLS = ['none', 'even', 'stripes', 'crossed', 'dots'] as const;
export type Fill = (typeof FILLS)[number];

/** UNITS: CSS pixels. */
export const LEAST_WIDTH_PX = 1;
export const MOST_WIDTH_PX = 12;
export const LEAST_STRENGTH_PCT = 10;
export const MOST_STRENGTH_PCT = 80;

export interface Look {
  readonly line: LineLook;
  readonly start: End;
  readonly end: End;
  readonly widthPx: number;
  readonly fill: Fill;
  /** How much of the ground the fill covers up. */
  readonly strengthPct: number;
  /** Its points are marked while it is not chosen too, as those of a measurement are. */
  readonly hasPoints: boolean;
}

/** What is measured: a dashed line whose points are marked, and a pale area. */
export const MEASURE_LOOK: Look = {
  line: 'dashed',
  start: 'none',
  end: 'none',
  widthPx: 2,
  fill: 'even',
  strengthPct: 20,
  hasPoints: true,
};

/** What is drawn and not measured: one firm line. */
const DRAW_LOOK: Look = { ...MEASURE_LOOK, line: 'solid', widthPx: 3, hasPoints: false };

const LOOKS: Readonly<Partial<Record<MeasureKind, Look>>> = {
  distance: MEASURE_LOOK,
  bearing: MEASURE_LOOK,
  area: MEASURE_LOOK,
  rings: MEASURE_LOOK,
  text: MEASURE_LOOK,
  arrow: { ...DRAW_LOOK, end: 'arrow' },
  corridor: { ...DRAW_LOOK, line: 'dash-dot', widthPx: 2, strengthPct: 30 },
  'wide-arrow': { ...DRAW_LOOK, strengthPct: 40 },
};

/** The look of the first drawing of its kind; the next ones look like the last. */
export const firstLookOf = (kind: MeasureKind): Look => LOOKS[kind] ?? DRAW_LOOK;
