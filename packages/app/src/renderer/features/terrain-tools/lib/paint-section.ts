/**
 * Paints the section along a line on a canvas (M2 plan 8).
 *
 * @remarks
 * Owns: the ground, the line of sight, the parts in the way, the two ends with their names, the scale of
 * heights and the cursor.
 * Does not own: the canvas and its size (`../ui/section-chart.tsx`).
 * Runs in: Electron renderer.
 */
import { COLORS } from '@/shared/ui/index.ts';
import type { Section } from './section.ts';

const color = COLORS.dark;
/** Room for the heights at the left, the names of the ends at the top and the lengths at the foot, in CSS pixels. */
export const MARGIN = { left: 52, right: 12, top: 26, bottom: 20 } as const;
const FONT = '11px Inter';
const NAME_FONT = '600 13px Inter';

/** A round step that cuts `span` in at most `count` parts. */
function stepFor(span: number, count: number): number {
  const rough = span / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  return ([1, 2, 5, 10].find((step) => step * power >= rough) ?? 10) * power;
}

/** `text`, cut with an ellipsis where it is wider than `width`. */
function fitted(context: CanvasRenderingContext2D, text: string, width: number): string {
  if (context.measureText(text).width <= width) return text;
  let end = text.length;
  while (end > 1 && context.measureText(`${text.slice(0, end)}…`).width > width) end -= 1;
  return `${text.slice(0, end)}…`;
}

export interface SectionTexts {
  /** A height or a distance in metres, with its unit. */
  readonly metres: (metres: number) => string;
  /** The names of the ends, as they are on the map. */
  readonly ends: readonly [string, string];
}

export function paintSection(
  context: CanvasRenderingContext2D,
  { width, height }: { readonly width: number; readonly height: number },
  { groundMm, lineMm, lengthMm }: Section,
  cursor: number | null,
  { metres, ends }: SectionTexts,
): void {
  context.clearRect(0, 0, width, height);
  const known = [...groundMm.filter((mm) => mm !== null), ...(lineMm ?? [])];
  if (known.length === 0 || groundMm.length < 2) return;
  const low = Math.min(...known);
  // Flat ground stays flat: at least 10 m of height are shown.
  const high = Math.max(Math.max(...known), low + 10_000);
  const pad = (high - low) * 0.06;
  const plot = {
    width: width - MARGIN.left - MARGIN.right,
    height: height - MARGIN.top - MARGIN.bottom,
  };
  const x = (i: number): number => MARGIN.left + (plot.width * i) / (groundMm.length - 1);
  const y = (mm: number): number =>
    MARGIN.top + plot.height * (1 - (mm - low + pad) / (high - low + 2 * pad));
  const foot = MARGIN.top + plot.height;

  context.font = FONT;
  context.textBaseline = 'middle';
  context.textAlign = 'right';
  const step = stepFor((high - low) / 1000, 4) * 1000;
  for (let mm = Math.ceil(low / step) * step; mm <= high; mm += step) {
    context.fillStyle = color.muted;
    context.fillText(metres(mm / 1000), MARGIN.left - 6, y(mm));
    context.fillStyle = color.line;
    context.fillRect(MARGIN.left, Math.round(y(mm)), plot.width, 1);
  }
  context.fillStyle = color.muted;
  context.textAlign = 'left';
  context.fillText('0', MARGIN.left, height - 8);
  context.textAlign = 'right';
  context.fillText(metres(lengthMm / 1000), width - MARGIN.right, height - 8);

  // The ground, in one piece for each run of known heights.
  const pieces: [number, number][] = [];
  for (const [i, mm] of groundMm.entries()) {
    const last = pieces.at(-1);
    if (mm === null) continue;
    if (last?.[1] === i - 1) last[1] = i;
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
  }

  if (lineMm !== null) {
    // What stands above the line.
    context.fillStyle = color['map-viewshed'];
    for (let i = 1; i < groundMm.length - 1; i += 1) {
      const [ground, line] = [groundMm[i] ?? null, lineMm[i] ?? 0];
      if (ground === null || ground <= line) continue;
      const half = plot.width / (groundMm.length - 1) / 2;
      context.fillRect(x(i) - half, y(ground), 2 * half + 0.5, y(line) - y(ground));
    }
    context.beginPath();
    context.moveTo(x(0), y(lineMm[0] ?? low));
    context.lineTo(x(groundMm.length - 1), y(lineMm.at(-1) ?? low));
    context.strokeStyle = color.accent;
    context.lineWidth = 2;
    context.stroke();
  }

  // The ends as they are on the map: at the eye and at the target, or on the ground where nobody looks.
  const last = groundMm.length - 1;
  for (const [i, name, align] of [
    [0, ends[0], 'left'],
    [last, ends[1], 'right'],
  ] as const) {
    const ground = groundMm[i] ?? null;
    const top = y(lineMm?.[i] ?? ground ?? low);
    context.fillStyle = color.accent;
    if (ground !== null) context.fillRect(x(i) - 1, top, 2, y(ground) - top);
    context.beginPath();
    context.arc(x(i), top, 5, 0, 2 * Math.PI);
    context.fill();
    context.strokeStyle = color['paper-ink'];
    context.lineWidth = 1.5;
    context.stroke();
    context.font = NAME_FONT;
    context.textAlign = align;
    context.fillStyle = color['ink-strong'];
    // Each name keeps to its half.
    context.fillText(
      fitted(context, name, plot.width / 2 - 8),
      x(i) + (align === 'left' ? -5 : 5),
      top - 14,
    );
    context.font = FONT;
  }

  if (cursor !== null) {
    const mm = groundMm[cursor] ?? null;
    context.fillStyle = color['ink-strong'];
    context.fillRect(Math.round(x(cursor)), MARGIN.top, 1, plot.height);
    if (mm !== null) {
      context.beginPath();
      context.arc(x(cursor), y(mm), 4, 0, 2 * Math.PI);
      context.fill();
    }
  }
}
