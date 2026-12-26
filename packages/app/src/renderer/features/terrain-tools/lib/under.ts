/**
 * Which kept line or view is under the pointer (M2 plan, T31).
 *
 * @remarks
 * Owns: `keptUnder` and `isBareAt`.
 * Does not own: what a tap on it does (`../ui/use-tools-input.ts`).
 * Runs in: Electron renderer.
 */
import type { Geodetic } from '@miltiadis/domain';
import type { MapAdapter } from '@/shared/map-adapter/index.ts';
import { isOffMap, type Kept } from '../model/kept.ts';
import type { ToolsState } from '../model/terrain-tools.ts';

type Pixel = readonly [number, number];

/** How far `p` is from the piece from `a` to `b`; from `a` where both are one place. */
export function distanceToPiece([px, py]: Pixel, [ax, ay]: Pixel, [bx, by]: Pixel): number {
  const [dx, dy] = [bx - ax, by - ay];
  const square = dx * dx + dy * dy;
  const along = square === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / square;
  const part = Math.min(1, Math.max(0, along));
  return Math.hypot(ax + part * dx - px, ay + part * dy - py);
}

/** The nearest one that is shown within `reachPx`; a view is met at its place. */
export function keptUnder(
  { camera }: Pick<MapAdapter, 'camera'>,
  kept: readonly Kept[],
  at: Geodetic,
  reachPx: number,
): Kept | null {
  const pixelOf = ({ lonDeg, latDeg }: Geodetic): Pixel => {
    const out = new Float64Array(2);
    camera.project(lonDeg, latDeg, out);
    return [out[0] ?? 0, out[1] ?? 0];
  };
  const p = pixelOf(at);
  let nearest: Kept | null = null;
  let nearestPx = reachPx;
  for (const each of kept) {
    if (isOffMap(each)) continue;
    const path = each.b === null ? [pixelOf(each.a)] : camera.projectPath([each.a, each.b]);
    for (const [i, to] of path.entries()) {
      const from = path[i - 1] ?? to;
      if (from === null || to === null) continue;
      const px = distanceToPiece(p, from, to);
      if (px <= nearestPx) [nearest, nearestPx] = [each, px];
    }
  }
  return nearest;
}

/** UNITS: CSS pixels. As far as a finger may miss what it means. */
const REACH_PX = 22;

/** Whether a tap at `at` means nothing to the terrain tools: none has the pointer, and nothing of theirs is there. */
export function isBareAt(
  map: Pick<MapAdapter, 'camera'>,
  { tool, isPicking, places: { line, observer }, kept }: ToolsState,
  at: Geodetic,
): boolean {
  if (tool !== null || isPicking) return false;
  const out = new Float64Array(2);
  const pixelOf = ({ lonDeg, latDeg }: Geodetic): Pixel => {
    map.camera.project(lonDeg, latDeg, out);
    return [out[0] ?? 0, out[1] ?? 0];
  };
  const p = pixelOf(at);
  const isNear = (place: Geodetic | null | undefined): boolean =>
    place != null && distanceToPiece(p, pixelOf(place), pixelOf(place)) <= REACH_PX;
  return ![line?.a, line?.b, observer].some(isNear) && keptUnder(map, kept, at, REACH_PX) === null;
}
