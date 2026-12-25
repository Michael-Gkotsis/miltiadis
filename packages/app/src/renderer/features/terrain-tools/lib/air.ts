/**
 * A line of sight as it stands in the air, for 3D (M2 plan, T39).
 *
 * @remarks
 * Owns: the course of the line over the map, seen and not seen, from the section that the service gave.
 * Does not own: whether something is in the way (the terrain service) or drawing (`shared/map-adapter`).
 * Runs in: Electron renderer.
 *
 * The section holds a straight line over ground that bulges with the earth. The ground of the map does not
 * bulge, so the line sags by the same amount here and the gap between the two stays the calculated one.
 */
import type { Geodetic } from '@miltiadis/domain';
import type { AirLine, AirPoint } from '@/shared/map-adapter/index.ts';
import type { Drawn } from './overlay.ts';

const GREEN = [0.36, 0.85, 0.45, 1] as const;
const AMBER = [0.96, 0.71, 0.24, 1] as const;
const RED = [0.95, 0.3, 0.25, 1] as const;
/** More steps than this are not seen on a line. */
const STEPS = 400;
/** `TER-CURV-V1`: 6/7 of the drop of a sphere of 6,371 km. */
const BULGE_PER_MM2 = 6 / 7 / (2 * 6_371_000_000);

const between = (a: Geodetic, b: Geodetic, part: number): Geodetic => ({
  latDeg: a.latDeg + (b.latDeg - a.latDeg) * part,
  lonDeg: a.lonDeg + (b.lonDeg - a.lonDeg) * part,
});

export function airLinesOf({ line, answer }: Drawn): AirLine[] {
  if (line?.b == null || answer === null) return [];
  const { a, b } = line;
  const { section } = answer;
  const { lineMm, groundMm, lengthMm } = section;
  if (lineMm === null) return [];
  const last = lineMm.length - 1;
  const step = Math.max(1, Math.ceil(last / STEPS));
  let blockAt = last + 1;
  for (const [i, mm] of lineMm.entries()) {
    const ground = groundMm[i] ?? null;
    if (i > 0 && i < last && ground !== null && ground > mm) {
      blockAt = i;
      break;
    }
  }
  const pointAt = (i: number): AirPoint => {
    const part = i / last;
    const bulgeMm = part * (1 - part) * lengthMm * lengthMm * BULGE_PER_MM2;
    const [ground, height] = [groundMm[i] ?? null, lineMm[i] ?? 0];
    return {
      ...between(a, b, part),
      heightM: (height - bulgeMm) / 1000,
      footM: ground === null || ground > height ? null : (ground - bulgeMm) / 1000 - 20,
    };
  };
  const stretch = (from: number, to: number): AirPoint[] => {
    const out: AirPoint[] = [];
    for (let i = from; i < to; i += step) out.push(pointAt(i));
    out.push(pointAt(to));
    return out;
  };
  if (blockAt > last) return [{ points: stretch(0, last), color: GREEN, isDashed: false, widthPx: 5 }];
  const required = answer.sight?.requiredMm ?? 0;
  const foot = (groundMm[last] ?? 0) / 1000;
  const mast = (heightM: number): AirPoint => ({ ...b, heightM, footM: null });
  return [
    {
      points: [mast(foot), mast(foot + required / 1000)],
      ...{ color: AMBER, isDashed: false, widthPx: 3 },
    },
    { points: stretch(0, blockAt), color: GREEN, isDashed: false, widthPx: 5 },
    { points: stretch(blockAt, last), color: RED, isDashed: true, widthPx: 4 },
  ];
}
