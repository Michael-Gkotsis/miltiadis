/**
 * A finished measurement as it is kept and listed (M1 plan 2.5, 8).
 *
 * @remarks
 * Owns: the shape.
 * Does not own: making one (`tool-machine.ts`) or keeping them (`measure-session.ts`).
 * Runs in: Electron renderer.
 */
import type { Geodetic } from '@miltiadis/domain';
import type { MeasureKind } from './tool-machine.ts';

export interface Measurement {
  /** Counts up through a session, so it also numbers the measurement in the list. */
  readonly id: number;
  readonly kind: MeasureKind;
  /** The corners; of range rings the one centre. */
  readonly points: readonly Geodetic[];
  /** The radii of range rings, in metres; empty for the other kinds. */
  readonly radiiM: readonly number[];
}
