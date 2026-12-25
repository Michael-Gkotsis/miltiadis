/**
 * A line of sight as it stands in the air of the 3D map (M2 plan, T40; ADR-0073).
 *
 * @remarks
 * Owns: the course of the line over the ground, seen and not seen, from the section that the service gave,
 * and the mast that shows how high something has to stand at the far end.
 * Does not own: whether something is in the way (the terrain service) or drawing (`shared/map-adapter`).
 * Runs in: Electron renderer.
 *
 * With the curve of the earth, the section holds a straight line over ground that bulges. The ground of the
 * map does not bulge, so the line sags by as much here, and the gap between the two stays the calculated one.
 */
import type { Geodetic } from '@miltiadis/domain';
import type { AirColor, AirLine, AirPoint } from '@/shared/map-adapter/index.ts';
import { COLORS } from '@/shared/ui/index.ts';
import type { Drawn } from './overlay.ts';

/** A colour of the design system, `#rrggbb`, as the graphics card takes it. */
function inkOf(hex: string): AirColor {
  const part = (at: number): number => Number.parseInt(hex.slice(at, at + 2), 16) / 255;
  return [part(1), part(3), part(5), 1];
}

const SEEN = inkOf(COLORS.dark.success);
const MAST = inkOf(COLORS.dark.accent);
const NOT_SEEN = inkOf(COLORS.dark.danger);
/** More steps than this are not seen on a line. */
const STEPS = 400;
/** `TER-CURV-V1`: 6/7 of the drop of a sphere of 6,371 km. */
const BULGE_PER_MM2 = 6 / 7 / (2 * 6_371_000_000);
/** The wall reaches this far into the ground, whose picture is a little coarser than the heights. */
const FOOT_DEPTH_M = 20;

/** How far the calculation raises the ground at `part` of a line for the curve of the earth. */
const bulgeMm = (part: number, lengthMm: number, isCurved: boolean): number =>
  isCurved ? part * (1 - part) * lengthMm * lengthMm * BULGE_PER_MM2 : 0;

const between = (a: Geodetic, b: Geodetic, part: number): Geodetic => ({
  latDeg: a.latDeg + (b.latDeg - a.latDeg) * part,
  lonDeg: a.lonDeg + (b.lonDeg - a.lonDeg) * part,
});

/** The lines in the air for one line of sight; none for a profile or without an answer. */
export function airLinesOf({ line, answer }: Drawn, isCurved: boolean): AirLine[] {
  if (line?.b == null || answer === null) return [];
  const { a, b } = line;
  const { lineMm, groundMm, lengthMm } = answer.section;
  if (lineMm === null || lineMm.length < 2) return [];
  const last = lineMm.length - 1;
  const pointAt = (part: number, hasWall: boolean): AirPoint => {
    const i = Math.min(last - 1, Math.floor(part * last));
    const rest = part * last - i;
    const lineAt = (lineMm[i] ?? 0) * (1 - rest) + (lineMm[i + 1] ?? 0) * rest;
    const ground = groundMm[Math.round(part * last)] ?? null;
    const sagMm = bulgeMm(part, lengthMm, isCurved);
    return {
      ...between(a, b, part),
      heightM: (lineAt - sagMm) / 1000,
      footM: hasWall && ground !== null ? (ground - sagMm) / 1000 - FOOT_DEPTH_M : null,
    };
  };
  const stretch = (from: number, to: number, hasWall: boolean): AirPoint[] => {
    const steps = Math.max(1, Math.min(STEPS, Math.ceil((to - from) * last)));
    return Array.from({ length: steps + 1 }, (_, i) =>
      pointAt(from + ((to - from) * i) / steps, hasWall),
    );
  };
  const block = answer.sight?.firstBlockDistMm ?? null;
  const seen = { color: SEEN, isDashed: false, widthPx: 5 };
  if (block === null || lengthMm === 0) return [{ points: stretch(0, 1, true), ...seen }];
  const blockedAt = Math.min(1, block / lengthMm);
  const footM = (groundMm[last] ?? 0) / 1000;
  const topM = footM + (answer.sight?.requiredMm ?? 0) / 1000;
  return [
    {
      points: [footM, topM].map((heightM) => ({ ...b, heightM, footM: null })),
      ...{ color: MAST, isDashed: false, widthPx: 3 },
    },
    { points: stretch(0, blockedAt, true), ...seen },
    { points: stretch(blockedAt, 1, false), color: NOT_SEEN, isDashed: true, widthPx: 4 },
  ];
}

/** The heights that the 3D map writes beside a blocked line, in millimetres; null for a line that is free. */
export function hitOf(
  { answer }: Drawn,
  isCurved: boolean,
): {
  readonly heightMm: number | null;
  readonly distanceMm: number;
  readonly requiredMm: number;
} | null {
  const block = answer?.sight?.firstBlockDistMm ?? null;
  if (answer?.sight == null || block === null) return null;
  const { groundMm, lengthMm } = answer.section;
  const part = lengthMm === 0 ? 0 : block / lengthMm;
  const ground = groundMm[Math.round(part * (groundMm.length - 1))] ?? null;
  return {
    heightMm: ground === null ? null : ground - bulgeMm(part, lengthMm, isCurved),
    distanceMm: block,
    requiredMm: answer.sight.requiredMm,
  };
}
