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

export interface Ring {
  readonly radiusM: number;
  /** What its area is filled with, as far in as the next smaller ring; `null` for no fill. */
  readonly paint: Paint | null;
  /** Shown on the map before the radius; may be empty. */
  readonly label: string;
}

export interface Measurement {
  /** Counts up through a session, so it also numbers the measurement in the list. */
  readonly id: number;
  readonly kind: MeasureKind;
  /** What the planner calls it, shown on the map; may be empty. Of a text it is the text. */
  readonly label: string;
  /** `null` for the colour of its kind. */
  readonly paint: Paint | null;
  /** The corners; of range rings and a text the one place. */
  readonly points: readonly Geodetic[];
  /** Further lines of a distance, each of two points or more, that mostly begin at one of its points. */
  readonly branches: readonly (readonly Geodetic[])[];
  /** Empty for the other kinds. */
  readonly rings: readonly Ring[];
}
