/**
 * A line of sight as it stands in the air of the 3D map (M2 plan, T40; ADR-0073).
 *
 * @remarks
 * Owns: the course of the line over the ground, seen and not seen, from the section that the service gave,
 * and the mast that shows how high something has to stand at the far end.
 * Does not own: whether something is in the way (the terrain service) or drawing (`shared/map-adapter`).
 * Runs in: Electron renderer.
 *
 * Where the curve of the earth counts, the line hangs between its ends in the answer itself, over a ground
 * that does not bulge, as that of the map.
 */
import type { AirLine, AirPoint } from '@/shared/map-adapter/index.ts';
import { ALL_SHOWN, blockShareOf, type Drawn } from './overlay.ts';
import { HIGHEST_TOLD_MM, topMmAt } from './section.ts';

/** More steps than this are not seen on a line. */
const STEPS = 400;
/** The wall reaches this far into the ground, whose picture is a little coarser than the heights. */
const FOOT_DEPTH_M = 20;

/** The lines in the air for one line of sight; none for a profile or without an answer. */
export function airLinesOf({ line, answer, shown = ALL_SHOWN }: Drawn): AirLine[] {
  const { from: first, to: end, opacity } = shown;
  if (line?.b == null || answer === null || opacity <= 0) return [];
  const { b } = line;
  const { lineMm, groundMm, lengthMm } = answer.section;
  if (lineMm === null || lineMm.length < 2) return [];
  const last = lineMm.length - 1;
  /** On the line between the middles of the cells of its ends, which is the one that was calculated. */
  const pointsAt = (part: number, hasWall: boolean): AirPoint[] => {
    const place = answer.placeAt(part);
    if (place === null) return [];
    const i = Math.min(last - 1, Math.floor(part * last));
    const rest = part * last - i;
    const lineAt = (lineMm[i] ?? 0) * (1 - rest) + (lineMm[i + 1] ?? 0) * rest;
    const ground = groundMm[Math.round(part * last)] ?? null;
    const footM = hasWall && ground !== null ? ground / 1000 - FOOT_DEPTH_M : null;
    return [{ ...place, heightM: lineAt / 1000, footM }];
  };
  /** What is there of a stretch of the line. */
  const stretch = (start: number, stop: number, hasWall: boolean): AirPoint[] => {
    const [from, to] = [Math.max(start, first), Math.min(stop, end)];
    if (to <= from) return [];
    const steps = Math.max(1, Math.min(STEPS, Math.ceil((to - from) * last)));
    return Array.from({ length: steps + 1 }, (_, i) =>
      pointsAt(from + ((to - from) * i) / steps, hasWall),
    ).flat();
  };
  const blockedAt = lengthMm === 0 ? null : blockShareOf(answer);
  const seen = { color: 'map-seen', isDashed: false, widthPx: 5, opacity } as const;
  if (blockedAt === null) return [{ points: stretch(0, 1, true), ...seen }];
  const footM = (groundMm[last] ?? 0) / 1000;
  const requiredMm = answer.sight?.requiredMm ?? 0;
  const hasMast = end >= 1 && requiredMm <= HIGHEST_TOLD_MM;
  const topM = footM + requiredMm / 1000;
  return [
    {
      points: hasMast ? [footM, topM].map((heightM) => ({ ...b, heightM, footM: null })) : [],
      color: 'map-drawing',
      isDashed: false,
      widthPx: 3,
      opacity,
    },
    { points: stretch(0, blockedAt, true), ...seen },
    {
      points: stretch(blockedAt, 1, false),
      color: 'map-blocked',
      isDashed: true,
      widthPx: 4,
      opacity,
    },
  ];
}

/** The heights that the 3D map writes beside a blocked line, in millimetres; null for a line that is free. */
export function hitOf({ answer }: Drawn): {
  readonly heightMm: number | null;
  readonly distanceMm: number;
  /** Null for one that is higher than is told. */
  readonly requiredMm: number | null;
} | null {
  const block = answer?.sight?.firstBlockDistMm ?? null;
  if (answer?.sight == null || block === null) return null;
  const { section, sight } = answer;
  const { groundMm, lengthMm } = section;
  const part = lengthMm === 0 ? 0 : block / lengthMm;
  return {
    heightMm: topMmAt(section, Math.round(part * (groundMm.length - 1))),
    distanceMm: block,
    requiredMm: sight.requiredMm > HIGHEST_TOLD_MM ? null : sight.requiredMm,
  };
}
