/**
 * A finished drawing as it is kept and listed: a measurement, range rings or a text (M1 plan 2.5, 8).
 *
 * @remarks
 * Owns: the shape and the colours to choose from.
 * Does not own: making one (`tool-machine.ts`), changing its shape (`../lib/shape.ts`) or keeping them
 * (`drawings.ts`).
 * Runs in: Electron renderer.
 */
import type { Geodetic } from '@miltiadis/domain';
import type { Look } from './look.ts';
import type { MeasureKind } from './kinds.ts';

/** The colours that a drawing can be given; each is a colour of the map (`../lib/paints.ts`). */
export const PAINTS = [
  'blue',
  'red',
  'green',
  'yellow',
  'orange',
  'violet',
  'brown',
  'black',
  'white',
] as const;
export type Paint = (typeof PAINTS)[number];

/** What a label is drawn round with, so that it reads on any ground. */
export const OUTLINES = ['light', 'dark', 'none'] as const;
export type Outline = (typeof OUTLINES)[number];

/** Where the label of a line stands: at its end, in its middle, or written along it again and again. */
export const LABEL_PLACES = ['end', 'middle', 'along'] as const;
export type LabelPlace = (typeof LABEL_PLACES)[number];

/** How the label of a drawing, or a text, is written on the map. */
export interface LabelStyle {
  readonly sizePx: number;
  readonly isBold: boolean;
  readonly isItalic: boolean;
  readonly outline: Outline;
  /** `null` for dark ink, or light ink where the outline is dark. */
  readonly paint: Paint | null;
  /** Only the label of a line can be chosen to stand elsewhere than at its end. */
  readonly place: LabelPlace;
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
  place: 'end',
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

/** The length and the width of a rectangle, an ellipse or a circle, whose one point is its middle. */
export interface Box {
  readonly kind: 'box';
  /** UNITS: metres, along `turnDeg` and across it. */
  readonly lengthM: number;
  readonly widthM: number;
  /** UNITS: degrees from true north, clockwise. */
  readonly turnDeg: number;
}

/** A sector round its one point, clockwise from one true bearing to the other. */
export interface Sector {
  readonly kind: 'sector';
  readonly fromDeg: number;
  readonly toDeg: number;
  /** UNITS: metres; nothing is drawn nearer than `nearM`. */
  readonly nearM: number;
  readonly farM: number;
}

/** How wide a line is on the ground: a corridor, or the body and the head of a wide arrow. */
export interface Strip {
  readonly kind: 'strip';
  readonly widthM: number;
  /** `null` for a corridor. */
  readonly headM: number | null;
}

export type Extent = Box | Sector | Strip;

/** None of them is a frame of an official symbol: no square, rectangle or diamond. */
export const MARKERS = [
  'dot',
  'ring',
  'triangle',
  'cross',
  'star',
  'flag',
  'house',
  'number',
] as const;
export type MarkerIcon = (typeof MARKERS)[number];

export interface Marker {
  readonly icon: MarkerIcon;
  readonly sizePx: number;
  /** Written in the marker `number`. */
  readonly number: number;
}

/** The first marker of a map; the next one looks like the last. */
export const FIRST_MARKER: Marker = { icon: 'dot', sizePx: 28, number: 1 };

export interface Measurement {
  /** Counts up through a session, so it also numbers the measurement in the list. */
  readonly id: number;
  readonly kind: MeasureKind;
  /** What the planner calls it, shown on the map; may be empty. Of a text it is the text. */
  readonly label: string;
  readonly labelStyle: LabelStyle;
  /** `null` for the colour of its kind; a text has only that of its label. */
  readonly paint: Paint | null;
  /** Range rings and a text have no use for it. */
  readonly look: Look;
  /** The figures are written on the map under the label. */
  readonly hasFigures: boolean;
  /** The size on the ground of the kinds that have one beside their points. */
  readonly extent: Extent | null;
  /** Only of a marker. */
  readonly marker: Marker | null;
  /**
   * The corners; the middle or the centre of a figure with a size; the one place of range rings, a text
   * or a marker; of a note what it points to and where its words stand.
   */
  readonly points: readonly Geodetic[];
  /** Further lines of a distance, each of two points or more, that mostly begin at one of its points. */
  readonly branches: readonly (readonly Geodetic[])[];
  /** Only a line and a drawn edge have another than `straight`; an edge does not run along roads. */
  readonly shape: LineShape;
  readonly bends: readonly Bend[];
  /** What was last found along the roads, while that is the shape. */
  readonly ways: readonly Way[];
  /** Empty for the other kinds. */
  readonly rings: readonly Ring[];
  /** The group that it is listed and hidden with, by its id in the project; `null` for none. */
  readonly groupId: number | null;
  /** The planner's own type that it is of (`own-types.ts`); its look can differ from that of the type. */
  readonly typeId: number | null;
  /** Nothing but its lock can be changed, and no drag takes it along; its group can say so too. */
  readonly isLocked: boolean;
  /** Taken off the map by its row in the list, where it stays. */
  readonly isHidden?: boolean;
}
