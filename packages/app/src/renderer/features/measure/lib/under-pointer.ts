/**
 * What of the finished drawings lies under a place on the screen.
 *
 * @remarks
 * Owns: how near is near enough, for a finger too.
 * Does not own: the shapes (`shape.ts`, `features.ts`) or what is done with what was found.
 * Runs in: Electron renderer.
 */
import type { Geodetic } from '@miltiadis/domain';
import type { MapCamera } from '@/shared/map-adapter/index.ts';
import type { Measurement } from '../model/measurement.ts';
import { pixelOf, type Pixel } from './draw-live.ts';
import { outlinesOf } from './outlines.ts';
import { legCourse } from './course.ts';
import { gripsOf } from './figures.ts';
import { legsOf, type Leg, type PointOf } from './shape.ts';

/** A finger takes a point from this far off: half of the minimum target. */
export const GRAB_PX = 22;
/** A line is thinner than a point and lies among others, so less is near enough. */
const LINE_PX = 12;
/** Drawings that differ by less lie in the same place for a hand: the one that comes first is meant. */
const SAME_PX = 1;

/** How far `p` is from the line between `a` and `b`, and at which part of it, 0 to 1, it is nearest. */
function nearestOn([x, y]: Pixel, [ax, ay]: Pixel, [bx, by]: Pixel): readonly [number, number] {
  const [dx, dy] = [bx - ax, by - ay];
  const length = dx * dx + dy * dy;
  const share = length === 0 ? 0 : ((x - ax) * dx + (y - ay) * dy) / length;
  const t = Math.min(1, Math.max(0, share));
  return [Math.hypot(x - ax - t * dx, y - ay - t * dy), t];
}

/** As `nearestOn`, for the line from `a` to `b` as it lies on the ground. */
function nearestOnGround(
  camera: MapCamera,
  p: Pixel,
  a: Geodetic,
  b: Geodetic,
): readonly [number, number] {
  const path = camera.projectPath([a, b]);
  let nearest: readonly [number, number] = [Infinity, 0];
  for (const [k, to] of path.entries()) {
    const from = path[k - 1];
    if (from == null || to === null) continue;
    const [away, part] = nearestOn(p, from, to);
    if (away < nearest[0]) nearest = [away, (k - 1 + part) / (path.length - 1)];
  }
  return nearest;
}

interface Nearest {
  readonly found: { readonly id: number } | undefined;
  readonly least: number;
}

/** Whether a place of the drawing `id`, `away` from the pointer, takes the place of what was found so far. */
function isNearer(away: number, id: number, { found, least }: Nearest): boolean {
  if (found === undefined) return away <= least;
  return found.id === id ? away < least : away < least - SAME_PX;
}

/** The point of `measurements` within a finger's reach of `at`, the nearest if there are several. */
export function pointUnder(
  camera: MapCamera,
  measurements: readonly Measurement[],
  at: Geodetic,
): PointOf | undefined {
  const [x, y] = pixelOf(camera, at);
  let found: PointOf | undefined;
  let least = GRAB_PX;
  for (const measurement of measurements) {
    const { id } = measurement;
    for (const point of gripsOf(measurement)) {
      const [px, py] = pixelOf(camera, point);
      const away = Math.hypot(px - x, py - y);
      if (!isNearer(away, id, { found, least })) continue;
      least = away;
      found = { id, at: point };
    }
  }
  return found;
}

/** The bent leg of `measurements` whose handle lies within a finger's reach of `at`. */
export function bendUnder(
  camera: MapCamera,
  measurements: readonly Measurement[],
  at: Geodetic,
): (Leg & { readonly id: number }) | undefined {
  const [x, y] = pixelOf(camera, at);
  for (const { id, bends } of measurements) {
    const found = bends.find(({ via }) => {
      const [px, py] = pixelOf(camera, via);
      return Math.hypot(px - x, py - y) <= GRAB_PX;
    });
    if (found !== undefined) return { id, a: found.a, b: found.b };
  }
  return undefined;
}

/** A leg under the pointer, with its number and the share of the steps of its course that is nearest. */
export interface LegUnder extends Leg {
  readonly id: number;
  readonly index: number;
  readonly share: number;
}

/** The leg of `measurements` that runs under `at`, for a finger too, the nearest if there are several. */
export function legUnder(
  camera: MapCamera,
  measurements: readonly Measurement[],
  at: Geodetic,
): LegUnder | undefined {
  const pixel = pixelOf(camera, at);
  let found: LegUnder | undefined;
  let least = GRAB_PX;
  for (const measurement of measurements) {
    for (const [i, leg] of legsOf(measurement).entries()) {
      const course = legCourse(measurement, i) ?? [];
      for (const [k, to] of course.entries()) {
        const [away, part] = nearestOnGround(camera, pixel, course[k - 1] ?? to, to);
        if (!isNearer(away, measurement.id, { found, least })) continue;
        least = away;
        const share = Math.max(0, k - 1 + part) / Math.max(1, course.length - 1);
        found = { id: measurement.id, ...leg, index: i, share };
      }
    }
  }
  return found;
}

/** The drawing whose line runs under `at`, the nearest if there are several. */
export function drawingUnder(
  camera: MapCamera,
  measurements: readonly Measurement[],
  at: Geodetic,
): Measurement | undefined {
  const pixel = pixelOf(camera, at);
  let found: Measurement | undefined;
  let least = LINE_PX;
  for (const measurement of measurements) {
    for (const outline of outlinesOf(measurement)) {
      let from: Geodetic | undefined;
      for (const to of outline) {
        const [away] = nearestOnGround(camera, pixel, from ?? to, to);
        from = to;
        if (!isNearer(away, measurement.id, { found, least })) continue;
        least = away;
        found = measurement;
      }
    }
  }
  return found;
}
