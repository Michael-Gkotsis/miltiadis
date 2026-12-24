/**
 * The movement of R-1000 (M1 plan 4.12): 1,000 fictional points in a window of 5 by 5 km, each with
 * a velocity of 1 to 15 m/s, from a seed.
 *
 * @remarks
 * Owns: the starts, the velocities and one tick of the movement, which turns back at the window's
 * edge.
 * Does not own: writing the ticks or showing them (`r1000.ts`).
 * Runs in: Electron renderer. No DOM.
 *
 * UNITS: places are whole millimetres in the grid of the pack's frame and advance by a whole step a
 * tick; a heading is a binary angle, 65,536 per turn, clockwise from grid north.
 */
import { seededInts } from '@miltiadis/domain/testing';
import type { GridRect, PointInstance } from '@/shared/map-adapter/index.ts';

export const R1000_COUNT = 1000;

const TURN = 65_536;
const SLOWEST_MM_S = 1000;
const FASTEST_MM_S = 15_000;

interface Mover {
  east: number;
  north: number;
  /** Millimetres a tick. */
  stepEast: number;
  stepNorth: number;
  previous: { east: number; north: number; heading: number };
}

const headingOf = (east: number, north: number): number =>
  Math.round((Math.atan2(east, north) / (2 * Math.PI)) * TURN + TURN) % TURN;

/** A place of 0 to `span`, turned back at both ends; true when it turned. */
function turned(place: number, span: number): readonly [number, boolean] {
  if (place < 0) return [-place, true];
  if (place > span) return [2 * span - place, true];
  return [place, false];
}

export interface Motion {
  /** Moves every point on by one tick. */
  step(): void;
  /** Point `index` between the tick before and this one. */
  instance(index: number): PointInstance;
}

export function createMotion(seed: number, window: GridRect, ticksPerSecond: number): Motion {
  const ints = seededInts(seed);
  const movers = Array.from({ length: R1000_COUNT }, (): Mover => {
    const east = ints.below(window.widthMm + 1);
    const north = ints.below(window.heightMm + 1);
    const speed = SLOWEST_MM_S + ints.below(FASTEST_MM_S - SLOWEST_MM_S + 1);
    const angle = (ints.below(TURN) / TURN) * 2 * Math.PI;
    const stepEast = Math.round((speed * Math.sin(angle)) / ticksPerSecond);
    const stepNorth = Math.round((speed * Math.cos(angle)) / ticksPerSecond);
    const previous = { east, north, heading: headingOf(stepEast, stepNorth) };
    return { east, north, stepEast, stepNorth, previous };
  });
  return {
    step() {
      for (const mover of movers) {
        const { east, north, stepEast, stepNorth } = mover;
        mover.previous = { east, north, heading: headingOf(stepEast, stepNorth) };
        const [newEast, isEastTurned] = turned(east + stepEast, window.widthMm);
        const [newNorth, isNorthTurned] = turned(north + stepNorth, window.heightMm);
        mover.east = newEast;
        mover.north = newNorth;
        if (isEastTurned) mover.stepEast = -stepEast;
        if (isNorthTurned) mover.stepNorth = -stepNorth;
      }
    },
    instance(index) {
      const mover = movers[index];
      if (mover === undefined) throw new RangeError(`perf: R-1000 has no point ${String(index)}`);
      return {
        prevEastMm: window.eastMm + mover.previous.east,
        prevNorthMm: window.northMm + mover.previous.north,
        eastMm: window.eastMm + mover.east,
        northMm: window.northMm + mover.north,
        prevHeading: mover.previous.heading,
        heading: headingOf(mover.stepEast, mover.stepNorth),
        icon: index % 4,
        flags: 0,
      };
    },
  };
}
