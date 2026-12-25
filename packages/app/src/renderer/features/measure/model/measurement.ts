/**
 * A finished drawing as it is kept and listed: a measurement, range rings or a text (M1 plan 2.5, 8).
 *
 * @remarks
 * Owns: the shape and the colours to choose from.
 * Does not own: making one (`tool-machine.ts`), changing its shape (`../lib/shape.ts`) or keeping them
 * (`measure-session.ts`).
 * Runs in: Electron renderer.
 */
import type { Geodetic } from '@miltiadis/domain';
import type { MeasureKind } from './tool-machine.ts';

/** The colours that a drawing can be given; each is a colour of the map (`../lib/paints.ts`). */
export const PAINTS = ['blue', 'red', 'green', 'orange', 'violet'] as const;
export type Paint = (typeof PAINTS)[number];

/** What a label is drawn round with, so that it reads on any ground. */
export const OUTLINES = ['light', 'dark', 'none'] as const;
export type Outline = (typeof OUTLINES)[number];

/** How the label of a drawing, or a text, is written on the map. */
export interface LabelStyle {
  readonly sizePx: number;
  readonly isBold: boolean;
  readonly isItalic: boolean;
  readonly outline: Outline;
  /** `null` for dark ink, or light ink where the outline is dark. */
  readonly paint: Paint | null;
  /** Clockwise on the screen, in degrees; only a text is turned. */
  readonly turnDeg: number;
}

/** The type sizes of the mock-up: a figure beside a line, and a text of its own. */
export const FIGURE_STYLE: LabelStyle = {
  sizePx: 12,
  isBold: false,
  isItalic: false,
  outline: 'light',
  paint: null,
  turnDeg: 0,
};
export const TEXT_STYLE: LabelStyle = { ...FIGURE_STYLE, sizePx: 16 };

export interface Ring {
  readonly radiusM: number;
  /** What its area is filled with, as far in as the next smaller ring; `null` for no fill. */
  readonly paint: Paint | null;
  /** Shown on the map before the radius; may be empty. */
  readonly label: string;
}

/** How a distance runs between its points: straight, as one smooth curve, or along the map's roads. */
export const SHAPES = ['straight', 'curved', 'roads'] as const;
export type LineShape = (typeof SHAPES)[number];

/** A leg that was bent by hand; it is named by its ends, as points are by their place. */
export interface Bend {
  readonly a: Geodetic;
  readonly b: Geodetic;
  /** Where the leg passes halfway. */
  readonly via: Geodetic;
}

/** The course that was found for a leg along the roads. */
export interface Way {
  readonly a: Geodetic;
  readonly b: Geodetic;
  readonly points: readonly Geodetic[];
  /** False where no road leads from one end to the other: the leg is then straight. */
  readonly isRoad: boolean;
  /** Set where no road was looked for, since the leg is too long to follow the roads at once. */
  readonly isTooLong?: boolean;
}

export interface Measurement {
  /** Counts up through a session, so it also numbers the measurement in the list. */
  readonly id: number;
  readonly kind: MeasureKind;
  /** What the planner calls it, shown on the map; may be empty. Of a text it is the text. */
  readonly label: string;
  readonly labelStyle: LabelStyle;
  /** `null` for the colour of its kind; a text has only that of its label. */
  readonly paint: Paint | null;
  /** The corners; of range rings and a text the one place. */
  readonly points: readonly Geodetic[];
  /** Further lines of a distance, each of two points or more, that mostly begin at one of its points. */
  readonly branches: readonly (readonly Geodetic[])[];
  /** Only a distance has another than `straight`. */
  readonly shape: LineShape;
  readonly bends: readonly Bend[];
  /** What was last found along the roads, while that is the shape. */
  readonly ways: readonly Way[];
  /** Empty for the other kinds. */
  readonly rings: readonly Ring[];
  /** Taken off the map by its row in the list, where it stays. */
  readonly isHidden?: boolean;
}
