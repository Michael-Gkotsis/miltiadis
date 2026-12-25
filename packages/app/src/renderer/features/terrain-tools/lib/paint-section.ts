/**
 * Paints the section along a line on a canvas (M2 plan 8).
 *
 * @remarks
 * Owns: the ground with its classes of slope, the estimated buildings and trees on it, the line of sight, the
 * parts in the way, the two ends with their names or the points of a drawn line with their numbers, its
 * steepest part, the chosen part, the strip of the kinds of ground, the scale of heights and the cursor.
 * Does not own: the colours of the look, which it is given, where things stand (`section-layout.ts`) or the
 * canvas and its size (`../ui/section-chart.tsx`).
 * Runs in: Electron renderer.
 */
import type { GroundKind } from '@/entities/ground/index.ts';
import type { Colors, ColorToken } from '@/shared/ui/index.ts';
import { gradeClassOf, type GradeClass } from './grade.ts';
import { groundFill, type GroundRun } from './ground-runs.ts';
import { SLOPE_CLASSES, VIEW_SWATCHES } from './looks.ts';
import type { Steepest } from './path.ts';
import type { SeenClass, SeenRun } from './seen-runs.ts';
import { MARGIN, type SectionLayout } from './section-layout.ts';
import { topMmAt, type Section } from './section.ts';

/** The canvas of the screen, or that of a picture. */
type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
/** The strip of the kinds of ground, below the foot, and the middle of the line of numbers below it. */
const STRIP = { top: 5, height: 16 } as const;
const NUMBERS_PX = 31;
/** The ground's own line; steeper is thicker too, so that colour is not the only sign. */
export const GRADE_WIDTHS: Readonly<Record<GradeClass, number>> = {
  flat: 1.5,
  gentle: 3,
  steep: 4.5,
  verySteep: 6,
};
const FONT = '11px Inter';
const NAME_FONT = '600 13px Inter';

/** A round step that cuts `span` in at most `count` parts. */
function stepFor(span: number, count: number): number {
  const rough = span / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  return ([1, 2, 5, 10].find((step) => step * power >= rough) ?? 10) * power;
}

/** `text`, cut with an ellipsis where it is wider than `width`. */
function fitted(context: Context, text: string, width: number): string {
  if (context.measureText(text).width <= width) return text;
  let end = text.length;
  while (end > 1 && context.measureText(`${text.slice(0, end)}…`).width > width) end -= 1;
  return `${text.slice(0, end)}…`;
}

/** What a section along a drawn line is marked with. */
export interface PathMarks {
  /** Where its points lie, as parts of the length, 0 to 1. */
  readonly stops: readonly number[];
  readonly steepest: Steepest | null;
}

export interface SectionMarks {
  /** How heights read, and the one that reads as zero; null at sea level. */
  readonly heights: {
    readonly zeroMm: number | null;
    readonly short: (mm: number) => string;
  };
  /** A distance in metres, with its unit. */
  readonly metres: (metres: number) => string;
  /** The names of the ends, as they are on the map, or the points of a drawn line. */
  readonly along: readonly [string, string] | PathMarks;
  /** The grade from each station to the next, where slopes are shown. */
  readonly grades: readonly (number | null)[] | null;
  /** The chosen part of the length, 0 to 1. */
  readonly part: readonly [number, number] | null;
  readonly runs: readonly GroundRun[];
  readonly kind: (kind: GroundKind) => string;
  /** What is seen of the line from a place; left out where nobody looks at it. */
  readonly seen?: readonly SeenRun[];
  /** The station that is read. */
  readonly cursor: number | null;
}

const isPath = (along: SectionMarks['along']): along is PathMarks => 'stops' in along;

export function paintSection(
  context: Context,
  layout: SectionLayout,
  section: Section,
  { heights, metres, along, grades, part, runs, kind, seen, cursor }: SectionMarks,
  color: Colors,
): void {
  const { groundMm, lineMm, lengthMm, objects = [] } = section;
  const { width, foot, y, lowMm: low, highMm: high } = layout;
  const last = groundMm.length - 1;
  const x = (station: number): number => layout.x(station / last);
  const right = MARGIN.left + width;

  context.font = FONT;
  context.textBaseline = 'middle';
  context.textAlign = 'right';
  const lines = Math.min(4, Math.max(1, Math.floor((y(low) - y(high)) / 22)));
  const step = stepFor((high - low) / 1000, lines) * 1000;
  // Round figures of what is read, so that the zero of another origin is among them.
  const zero = heights.zeroMm ?? 0;
  for (let mm = zero + Math.ceil((low - zero) / step) * step; mm <= high; mm += step) {
    const isOrigin = heights.zeroMm !== null && mm === zero;
    context.fillStyle = isOrigin ? color.accent : color.muted;
    context.fillText(heights.short(mm), MARGIN.left - 6, y(mm));
    context.fillStyle = isOrigin ? color.accent : color.line;
    context.fillRect(MARGIN.left, Math.round(y(mm)), width, 1);
  }
  if (!isPath(along)) {
    context.fillStyle = color.muted;
    context.textAlign = 'left';
    context.fillText('0', MARGIN.left, foot + NUMBERS_PX);
    context.textAlign = 'right';
    context.fillText(metres(lengthMm / 1000), right, foot + NUMBERS_PX);
  }

  // The ground, in one piece for each run of known heights.
  const pieces: [number, number][] = [];
  for (const [i, mm] of groundMm.entries()) {
    const piece = pieces.at(-1);
    if (mm === null) continue;
    if (piece?.[1] === i - 1) piece[1] = i;
    else pieces.push([i, i]);
  }
  for (const [from, to] of pieces) {
    context.beginPath();
    for (let i = from; i <= to; i += 1) context.lineTo(x(i), y(groundMm[i] ?? low));
    context.strokeStyle = color['ink-2'];
    context.lineWidth = 1.5;
    context.stroke();
    context.lineTo(x(to), foot);
    context.lineTo(x(from), foot);
    context.fillStyle = color.control;
    context.fill();
    if (seen !== undefined) paintSeen(context, layout, seen, color);
  }

  // What stands on it, over the middle of its station.
  const half = width / last / 2;
  for (const [i, object] of objects.entries()) {
    const ground = groundMm[i] ?? null;
    if (object === null || ground === null) continue;
    context.fillStyle = color[object.kind === 'trees' ? 'map-block-trees' : 'map-block-building'];
    const top = y(ground + object.heightMm);
    context.fillRect(x(i) - half, top, 2 * half + 0.5, y(ground) - top);
  }

  if (part !== null) {
    const [from, to] = part.map(layout.x);
    if (from !== undefined && to !== undefined) {
      context.globalAlpha = 0.2;
      context.fillStyle = color.accent;
      context.fillRect(from, MARGIN.top, to - from, foot - MARGIN.top);
      context.globalAlpha = 1;
      for (const edge of [from, to]) context.fillRect(edge - 1, MARGIN.top, 2, foot - MARGIN.top);
    }
  }

  if (lineMm !== null) {
    // What stands above the line.
    context.fillStyle = color['map-blocked'];
    for (let i = 1; i < last; i += 1) {
      const [top, line] = [topMmAt(section, i), lineMm[i] ?? 0];
      if (top === null || top <= line) continue;
      context.fillRect(x(i) - half, y(top), 2 * half + 0.5, y(line) - y(top));
    }
    context.beginPath();
    context.moveTo(x(0), y(lineMm[0] ?? low));
    context.lineTo(x(last), y(lineMm.at(-1) ?? low));
    context.strokeStyle = color.accent;
    context.lineWidth = 2;
    context.stroke();
  }

  if (isPath(along) && along.steepest !== null) {
    const { from, to } = along.steepest;
    context.beginPath();
    for (let i = from; i <= to; i += 1) context.lineTo(x(i), y(groundMm[i] ?? low));
    context.lineTo(x(to), foot);
    context.lineTo(x(from), foot);
    context.fillStyle = color['map-blocked'];
    // Where the line itself has the colours of the slopes, they stay the clearer sign.
    context.globalAlpha = grades === null ? 1 : 0.4;
    context.fill();
    context.globalAlpha = 1;
  }
  if (grades !== null) paintGrades(context, grades, (i) => [x(i), y(groundMm[i] ?? low)], color);
  paintStrip(context, layout, runs, kind, color);

  if (isPath(along)) {
    paintStops(
      context,
      along.stops,
      layout,
      (at) => groundMm[Math.round(at * last)] ?? null,
      color,
    );
  } else {
    // The ends as they are on the map: at the eye and at the target, or on the ground where nobody looks.
    for (const [i, name, align] of [
      [0, along[0], 'left'],
      [last, along[1], 'right'],
    ] as const) {
      const ground = groundMm[i] ?? null;
      const top = y(lineMm?.[i] ?? ground ?? low);
      context.fillStyle = color.accent;
      if (ground !== null) context.fillRect(x(i) - 1, top, 2, y(ground) - top);
      context.beginPath();
      context.arc(x(i), top, 5, 0, 2 * Math.PI);
      context.fill();
      context.strokeStyle = color['map-edge'];
      context.lineWidth = 1.5;
      context.stroke();
      context.font = NAME_FONT;
      context.textAlign = align;
      context.fillStyle = color['ink-strong'];
      // Each name keeps to its half.
      context.fillText(
        fitted(context, name, width / 2 - 8),
        x(i) + (align === 'left' ? -5 : 5),
        top - 14,
      );
      context.font = FONT;
    }
  }

  if (cursor !== null) {
    const mm = groundMm[cursor] ?? null;
    context.fillStyle = color['ink-strong'];
    context.fillRect(Math.round(x(cursor)), MARGIN.top, 1, foot - MARGIN.top);
    if (mm !== null) {
      context.beginPath();
      context.arc(x(cursor), y(mm), 4, 0, 2 * Math.PI);
      context.fill();
    }
  }
}

const SEEN_LOOKS: Readonly<Record<SeenClass, keyof typeof VIEW_SWATCHES>> = {
  seen: 'seen',
  uncertain: 'marginal',
  probablyHidden: 'probablyHidden',
  hidden: 'hidden',
  unknown: 'unknown',
};

/** Fills the shape that was drawn last with what is seen of it: solid, dots or stripes, whole or broken. */
function paintSeen(
  context: Context,
  { x, foot }: SectionLayout,
  seen: readonly SeenRun[],
  color: Colors,
): void {
  context.save();
  context.clip();
  for (const { from, to, class: of } of seen) {
    const { color: name, pattern } = VIEW_SWATCHES[SEEN_LOOKS[of]];
    const fill = color[name];
    const [left, right] = [x(from), x(to)];
    context.fillStyle = fill;
    context.globalAlpha = pattern === 'solid' ? 1 : 0.25;
    context.fillRect(left, 0, right - left, foot);
    context.globalAlpha = 1;
    if (pattern === 'solid') continue;
    context.save();
    context.beginPath();
    context.rect(left, 0, right - left, foot);
    context.clip();
    context.beginPath();
    if (pattern === 'stripes' || pattern === 'broken-stripes') {
      // From a fixed corner, so that the stripes of one part go on in the next.
      for (let at = Math.floor(left / 7) * 7; at < right + foot; at += 7) {
        context.moveTo(at, 0);
        context.lineTo(at - foot, foot);
      }
      context.strokeStyle = fill;
      context.lineWidth = 2;
      context.setLineDash(pattern === 'stripes' ? [] : [8, 5]);
      context.stroke();
    } else {
      for (let across = Math.floor(left / 6) * 6; across < right + 6; across += 6) {
        for (let down = 0; down < foot; down += 6) context.rect(across, down, 3, 3);
      }
      context.fill();
    }
    context.restore();
  }
  context.restore();
}

const GRADE_COLORS = new Map<GradeClass, ColorToken>(
  SLOPE_CLASSES.map(({ id, color: of }) => [id, of]),
);

/** The ground's line in the classes of its slope, one stroke for each run of a class. */
function paintGrades(
  context: Context,
  grades: readonly (number | null)[],
  at: (station: number) => readonly [number, number],
  color: Colors,
): void {
  context.lineJoin = 'round';
  let from = 0;
  while (from < grades.length) {
    const classAt = (i: number): GradeClass => gradeClassOf(grades[i] ?? 0);
    const id = classAt(from);
    let to = from + 1;
    while (to < grades.length && classAt(to) === id) to += 1;
    const name = GRADE_COLORS.get(id);
    if (name !== undefined) {
      context.beginPath();
      for (let i = from; i <= to; i += 1) context.lineTo(...at(i));
      // Edged as a drawing on the map is: a light colour would be lost on the panel of the look for the day.
      context.strokeStyle = color['map-edge'];
      context.lineWidth = GRADE_WIDTHS[id] + 2;
      context.stroke();
      context.strokeStyle = color[name];
      context.lineWidth = GRADE_WIDTHS[id];
      context.stroke();
    }
    from = to;
  }
}

/** The kinds of ground in the colours of the map, each with its name where that has room. */
function paintStrip(
  context: Context,
  { x, foot }: SectionLayout,
  runs: readonly GroundRun[],
  word: SectionMarks['kind'],
  color: Colors,
): void {
  const top = foot + STRIP.top;
  context.textAlign = 'center';
  for (const { from, to, kind } of runs) {
    if (kind === null) continue;
    const [left, width] = [x(from), x(to) - x(from)];
    context.fillStyle = color[groundFill(kind)];
    context.fillRect(left, top, Math.max(1, width - 1), STRIP.height);
    const name = word(kind);
    if (context.measureText(name).width > width - 6) continue;
    // Snow is the one kind that stays light in every look.
    context.fillStyle = color[kind === 'snow' ? 'map-edge' : 'map-ink'];
    context.fillText(name, left + width / 2, top + STRIP.height / 2 + 0.5);
  }
}

/** Room that the number of a point needs along the foot, in CSS pixels. */
const NUMBER_PX = 18;

/** The points of a drawn line on the ground, numbered along the foot. */
function paintStops(
  context: Context,
  stops: readonly number[],
  { x: xAt, y, foot }: SectionLayout,
  heightAt: (part: number) => number | null,
  color: Colors,
): void {
  context.textAlign = 'center';
  // Points that stand close together share the room: the later of them keep their mark alone.
  let free = 0;
  for (const [i, part] of stops.entries()) {
    const [x, mm] = [xAt(part), heightAt(part)];
    if (mm !== null) {
      context.setLineDash([2, 3]);
      context.beginPath();
      context.moveTo(x, y(mm));
      context.lineTo(x, foot);
      context.strokeStyle = color.muted;
      context.lineWidth = 1;
      context.stroke();
      context.setLineDash([]);
      context.beginPath();
      context.arc(x, y(mm), 4, 0, 2 * Math.PI);
      context.fillStyle = color.accent;
      context.fill();
      context.strokeStyle = color['map-edge'];
      context.stroke();
    }
    if (x < free) continue;
    context.fillStyle = color.muted;
    context.fillText(String(i + 1), x, foot + NUMBERS_PX);
    free = x + NUMBER_PX;
  }
}
