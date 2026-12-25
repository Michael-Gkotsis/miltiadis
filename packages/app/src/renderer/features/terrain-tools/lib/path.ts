/**
 * The way along a line that somebody drew, as stations for a section (M2 plan, T32).
 *
 * @remarks
 * Owns: the stations at even steps along all legs, where each point of the line lies among them, and the
 * steepest part.
 * Does not own: the heights (the terrain service) or the course of the line (`features/measure`).
 * Runs in: Electron renderer.
 */
import { geodesicInverse, type Geodetic, type PackFrame } from '@miltiadis/domain';
import { gridPointOf, placeOf, type GridPlace } from '@/shared/lib/index.ts';
import type { Section } from './section.ts';

/** The legs of one line, each a course of places; one begins where the last one ends. */
export type Legs = readonly (readonly Geodetic[])[];

export interface Station {
  readonly at: Geodetic;
  /** Null off the grid. */
  readonly onGrid: GridPlace | null;
}

export interface Walk {
  readonly lengthMm: number;
  readonly stations: readonly Station[];
  /** Where the points of the line lie, as parts of its length, 0 to 1. */
  readonly stops: readonly number[];
}

/** More than any line across a pack of 100 km needs on cells of 16 m; beyond it the steps grow. */
export const MAX_STATIONS = 8000;

const share = (from: number, to: number, part: number): number => from + (to - from) * part;

/** Stations at most `cellMm` apart; null for a line without a length. */
export function walkAlong(frame: PackFrame, legs: Legs, cellMm: number): Walk | null {
  const pieces: { readonly a: Geodetic; readonly b: Geodetic; readonly endM: number }[] = [];
  const ends = [0];
  let lengthM = 0;
  for (const leg of legs) {
    for (const [i, b] of leg.entries()) {
      const a = leg[i - 1];
      const line = a === undefined ? undefined : geodesicInverse(a, b);
      if (a === undefined || line?.ok !== true || line.value.distanceM === 0) continue;
      lengthM += line.value.distanceM;
      pieces.push({ a, b, endM: lengthM });
    }
    ends.push(lengthM);
  }
  if (pieces.length === 0) return null;
  const steps = Math.min(Math.max(Math.ceil((lengthM * 1000) / cellMm), 1), MAX_STATIONS - 1);
  const stations: Station[] = [];
  let startM = 0;
  let next = 0;
  for (const [i, { a, b, endM }] of pieces.entries()) {
    const [from, to] = [gridPointOf(frame, a), gridPointOf(frame, b)];
    // The last piece takes the last station, whatever the sums were rounded to.
    const isLast = i === pieces.length - 1;
    for (; next <= steps && (isLast || (lengthM * next) / steps <= endM); next += 1) {
      const part = Math.min(1, ((lengthM * next) / steps - startM) / (endM - startM));
      if (from !== null && to !== null) {
        const onGrid = {
          xMm: Math.round(share(from.xMm, to.xMm, part)),
          yMm: Math.round(share(from.yMm, to.yMm, part)),
        };
        stations.push({ at: placeOf(frame, onGrid) ?? a, onGrid });
      } else {
        const at = {
          latDeg: share(a.latDeg, b.latDeg, part),
          lonDeg: share(a.lonDeg, b.lonDeg, part),
        };
        stations.push({ at, onGrid: gridPointOf(frame, at) });
      }
    }
    startM = endM;
  }
  return { lengthMm: lengthM * 1000, stations, stops: ends.map((endM) => endM / lengthM) };
}

/** The steepest stretch, up or down, between two stations. */
export interface Steepest {
  readonly from: number;
  readonly to: number;
  readonly percent: number;
}

/** Shorter than this, a step of the ground says more of the error of the heights than of a slope. */
const STRETCH_MM = 100_000;

/** Null where the line is shorter than a stretch, where no stretch has all its heights, or on the flat. */
export function steepestOf({ groundMm, lengthMm }: Section): Steepest | null {
  const stepMm = lengthMm / (groundMm.length - 1);
  const width = Math.max(1, Math.round(STRETCH_MM / stepMm));
  let found: Steepest | null = null;
  // Where the last height that is not known lies: a stretch may not reach over it.
  let gap = -1;
  for (const [to, height] of groundMm.entries()) {
    if (height === null) gap = to;
    const from = to - width;
    const start = groundMm[from] ?? null;
    if (height === null || start === null || from <= gap) continue;
    const percent = (Math.abs(height - start) / (width * stepMm)) * 100;
    if (percent >= 1 && percent > (found?.percent ?? 0)) found = { from, to, percent };
  }
  return found;
}
