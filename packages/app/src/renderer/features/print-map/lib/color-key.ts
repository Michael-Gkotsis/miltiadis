/**
 * The key to the colours of a calculation, in a corner of the printed map.
 *
 * @remarks
 * Owns: its box, its rows and how a pattern looks beside its word.
 * Does not own: which colours there are and their words (the caller hands them over).
 * Runs in: every runtime. No DOM.
 *
 * It stands on the map, since the foot of the sheet is full and most maps have no such colours.
 *
 * UNITS: millimetres of paper.
 */
import { svg, type SvgNode } from '@/shared/lib/index.ts';
import { FAINT_INK, fitted, INK, LETTER, PAPER, textAt, widthOf } from './paper.ts';
import type { ExplainedColors } from './printed-map.ts';

const EDGE = 2;
const LINE = 4;
const SAMPLE = { width: 6, height: 2.8 };
const TEXT_AT = SAMPLE.width + 1.6;
const MOST_WIDTH = 62;
/** Of the strength of a class: what the map gives the ground behind its pattern (`analysis/shaders.ts`). */
const GROUND = { solid: 1, stripes: 0.25, 'broken-stripes': 0.25, dots: 0.35 };

type Look = ExplainedColors['rows'][number]['look'];

/** The colour of a class in a small frame, `y` its upper edge. */
function sample({ color, pattern, opacity = 1 }: Look, y: number): SvgNode {
  const { width, height } = SAMPLE;
  const strokes = [1, 2.6, 4.2].map((x) =>
    svg('path', {
      d: `M${String(x - 0.8)} ${String(y + height)}L${String(x + 1.6)} ${String(y)}`,
      stroke: color,
      'stroke-width': 0.6,
      'stroke-opacity': opacity,
      ...(pattern === 'broken-stripes' && { 'stroke-dasharray': '1 0.7' }),
    }),
  );
  const dots = [1.2, 3, 4.8].flatMap((x) =>
    [0.8, 2].map((up) =>
      svg('circle', { cx: x, cy: y + up, r: 0.42, fill: color, 'fill-opacity': opacity }),
    ),
  );
  return svg(
    'g',
    {},
    svg('rect', {
      x: 0,
      y,
      width,
      height,
      fill: color,
      'fill-opacity': opacity * GROUND[pattern],
    }),
    pattern === 'stripes' || pattern === 'broken-stripes' ? strokes : null,
    pattern === 'dots' ? dots : null,
    svg('rect', { x: 0, y, width, height, fill: 'none', stroke: '#777777', 'stroke-width': 0.1 }),
  );
}

/** The key with its lower left corner at `left`, `bottom`; null when nothing is to be explained. */
export function colorKey(
  all: readonly ExplainedColors[],
  left: number,
  bottom: number,
): SvgNode | null {
  if (all.length === 0) return null;
  const room = MOST_WIDTH - 2 * EDGE;
  const lines = all.flatMap(({ title, note, rows }) => [
    { text: title, at: 0, look: null, size: LETTER.text, weight: 700 as const, fill: INK },
    ...rows.map(({ look, label }) => ({
      text: label,
      at: TEXT_AT,
      look,
      size: LETTER.text,
      weight: undefined,
      fill: INK,
    })),
    ...(note === null
      ? []
      : [
          { text: note, at: 0, look: null, size: LETTER.small, weight: undefined, fill: FAINT_INK },
        ]),
  ]);
  const written = lines.map((line) => ({
    ...line,
    ...fitted(line.text, room - line.at, line.size),
  }));
  const width =
    2 * EDGE + Math.min(room, Math.max(...written.map((l) => l.at + widthOf(l.text, l.size))));
  const height = 2 * EDGE + lines.length * LINE;
  const top = bottom - height;
  return svg(
    'g',
    { transform: `translate(${left.toFixed(3)} ${top.toFixed(3)})` },
    svg('rect', { width, height, fill: PAPER, stroke: INK, 'stroke-width': 0.2 }),
    svg(
      'g',
      { transform: `translate(${String(EDGE)} ${String(EDGE)})` },
      written.map(({ text, at, look, size, weight, fill }, i) => [
        look === null ? null : sample(look, i * LINE + 0.5),
        textAt(at, i * LINE + 2.8, text, {
          size,
          fill,
          ...(weight === undefined ? {} : { weight }),
        }),
      ]),
    ),
  );
}
