/**
 * Where everything of a section stands in its chart (M2 plan, T60).
 *
 * @remarks
 * Owns: the scale of lengths and of heights, with heights stretched to fill the chart or both alike.
 * Does not own: painting (`paint-section.ts`) or the handles over the chart (`../ui/part-handles.tsx`).
 * Runs in: Electron renderer.
 */
import { topMmAt, type Section } from './section.ts';

/**
 * Room for the heights at the left, the names of the ends at the top, and the kinds of ground and the lengths
 * at the foot. UNITS: CSS pixels.
 */
export const MARGIN = { left: 52, right: 14, top: 28, bottom: 40 } as const;

/** Flat ground stays flat: at least this much height is shown. */
const LEAST_SPAN_MM = 10_000;
const PAD = 0.06;

export interface SectionLayout {
  /** Width of the drawn line; in true scale a short steep one does not fill the chart. */
  readonly width: number;
  /** Where the ground ends below. */
  readonly foot: number;
  readonly lowMm: number;
  readonly highMm: number;
  /** How many times larger heights are drawn than lengths. */
  readonly stretch: number;
  /** Across, for a part of the length from 0 to 1. */
  readonly x: (part: number) => number;
  readonly partAt: (x: number) => number;
  readonly y: (mm: number) => number;
}

/** Null where there is nothing to draw. */
export function layoutOf(
  section: Section,
  size: { readonly width: number; readonly height: number },
  isTrueScale: boolean,
): SectionLayout | null {
  const { groundMm, lineMm, lengthMm } = section;
  let lowMm = Infinity;
  let highest = -Infinity;
  for (const heights of [groundMm, groundMm.map((_, i) => topMmAt(section, i)), lineMm ?? []]) {
    for (const mm of heights) {
      if (mm === null) continue;
      lowMm = Math.min(lowMm, mm);
      highest = Math.max(highest, mm);
    }
  }
  const room = {
    width: size.width - MARGIN.left - MARGIN.right,
    height: size.height - MARGIN.top - MARGIN.bottom,
  };
  if (lowMm === Infinity || groundMm.length < 2 || lengthMm <= 0) return null;
  if (room.width <= 0 || room.height <= 0) return null;
  const highMm = Math.max(highest, lowMm + LEAST_SPAN_MM);
  const padMm = (highMm - lowMm) * PAD;
  const spanMm = highMm - lowMm + 2 * padMm;
  const tallest = room.height / spanMm;
  const across = isTrueScale ? Math.min(room.width / lengthMm, tallest) : room.width / lengthMm;
  const up = isTrueScale ? across : tallest;
  const width = lengthMm * across;
  const foot = MARGIN.top + room.height;
  return {
    width,
    foot,
    lowMm,
    highMm,
    stretch: up / across,
    x: (part) => MARGIN.left + width * part,
    partAt: (x) => Math.min(1, Math.max(0, (x - MARGIN.left) / width)),
    y: (mm) => foot - (mm - lowMm + padMm) * up,
  };
}
