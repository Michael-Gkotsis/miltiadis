/**
 * The height profile that a video shows beside the map (M2 plan 1.11, T105).
 *
 * @remarks
 * Owns: `chartMarks`: the panel with the ground along a line, as far as the line has come, its highest and
 * lowest height and its length.
 * Does not own: which profile it is and what its heights read (the terrain tools say), where the panel stands
 * (`frame-marks.ts`) or drawing the marks (`draw-marks.ts`).
 * Runs in: every runtime. No DOM.
 */
import {
  cut,
  DARK,
  DARK_STRENGTH,
  FOOT,
  LIGHT,
  type Mark,
  type Measure,
  type Point,
  type TextMark,
} from './mark.ts';

export interface FrameChart {
  readonly name: string;
  /** The ground at even distances along the line; null where no height is known. UNITS: millimetres. */
  readonly groundMm: readonly (number | null)[];
  readonly heightText: (mm: number) => string;
  /** The length of the whole line. */
  readonly length: string;
  /** The part of the line that is there, 0 to 1. */
  readonly from: number;
  readonly to: number;
  /** Whether the rest of the ground is shown faintly. */
  readonly hasRest: boolean;
  /** How much of the panel is there, 0 to 1. */
  readonly opacity: number;
}

export const CHART_HEIGHT = 220;
const PADDING = 14;
const NAME_PX = 20;
const TEXT_PX = 16;
const HEAD = 36;
const FEET = 26;
const GAP = 10;
/** As the lines of the terrain tools on the map, with no colour of their own. */
const ACCENT = '#f2b441';
const FILL_STRENGTH = 0.35;
const REST_STRENGTH = 0.35;
const TIP = 5;
/** More places than this would not be seen apart. */
const MOST_PLACES = 600;
/** Flat ground stays flat: at least this much height is shown. */
const LEAST_SPAN_MM = 10_000;

/** The ground from one part of the length to another, in one piece for each run of known heights. */
function piecesOf(
  { groundMm }: Pick<FrameChart, 'groundMm'>,
  from: number,
  to: number,
): (readonly [part: number, mm: number])[][] {
  const last = groundMm.length - 1;
  const heightAt = (part: number): number | null => {
    const at = part * last;
    const [a, b] = [groundMm[Math.floor(at)] ?? null, groundMm[Math.ceil(at)] ?? null];
    return a === null || b === null ? null : a + (b - a) * (at - Math.floor(at));
  };
  // The places are the same whatever part is there, so that the ground does not tremble as it comes.
  const places = Math.min(last, MOST_PLACES);
  const inside = Array.from({ length: places + 1 }, (_, i) => i / places).filter(
    (part) => part > from && part < to,
  );
  const pieces: (readonly [number, number])[][] = [[]];
  for (const part of [from, ...inside, to]) {
    const mm = heightAt(part);
    if (mm === null) pieces.push([]);
    else pieces.at(-1)?.push([part, mm]);
  }
  return pieces.filter((piece) => piece.length > 1);
}

/** The panel at `left` and `top`, `width` wide; nothing where no height is known. */
export function chartMarks(
  chart: FrameChart,
  { left, top, width }: { readonly left: number; readonly top: number; readonly width: number },
  measure: Measure,
): readonly Mark[] {
  const { name, groundMm, heightText, length, from, to, hasRest, opacity } = chart;
  let [low, high] = [Infinity, -Infinity];
  for (const mm of groundMm) {
    if (mm === null) continue;
    low = Math.min(low, mm);
    high = Math.max(high, mm);
  }
  if (groundMm.length < 2 || low === Infinity || opacity <= 0) return [];

  const marks: Mark[] = [];
  const text = (x: number, y: number, words: string, look: Partial<TextMark> = {}): void => {
    const { size = TEXT_PX, isStrong = false } = look;
    marks.push({
      kind: 'text',
      x,
      y: y + FOOT * size,
      text: words,
      size,
      isStrong,
      isMiddle: false,
      color: LIGHT,
      strength: opacity,
      width: measure(words, size, isStrong),
    });
  };
  marks.push({
    kind: 'box',
    x: left,
    y: top,
    width,
    height: CHART_HEIGHT,
    color: DARK,
    strength: DARK_STRENGTH * opacity,
  });
  const widthOfName = (part: string): number => measure(part, NAME_PX, true);
  text(left + PADDING, top + HEAD / 2 + 2, cut(name, width - 2 * PADDING, widthOfName), {
    size: NAME_PX,
    isStrong: true,
  });

  const [highText, lowText] = [heightText(high), heightText(low)];
  const widthOf = (words: string): number => measure(words, TEXT_PX, false);
  const x0 = left + PADDING + Math.max(widthOf(highText), widthOf(lowText)) + GAP;
  const across = left + width - PADDING - x0;
  const [ceiling, foot] = [top + HEAD + TEXT_PX / 2, top + CHART_HEIGHT - FEET - 6];
  const base = foot - TEXT_PX / 2;
  const span = Math.max(high - low, LEAST_SPAN_MM);
  const at = ([part, mm]: readonly [number, number]): Point => [
    x0 + part * across,
    base - ((mm - low) / span) * (base - ceiling),
  ];
  const [, highest] = at([0, high]);
  // On flat ground the two would lie over each other, and say the same.
  if (base - highest >= TEXT_PX) text(left + PADDING, highest, highText);
  text(left + PADDING, base, lowText);
  text(left + width - PADDING - widthOf(length), top + CHART_HEIGHT - FEET / 2 - 2, length);

  const line = (points: readonly Point[], color: string, strength: number): void => {
    marks.push({ kind: 'line', points, color, strength });
  };
  line(
    [
      [x0, foot],
      [x0 + across, foot],
    ],
    LIGHT,
    REST_STRENGTH * opacity,
  );
  if (hasRest) {
    for (const piece of piecesOf(chart, 0, 1)) line(piece.map(at), LIGHT, REST_STRENGTH * opacity);
  }
  if (to <= from) return marks;
  const there = piecesOf(chart, from, to);
  for (const piece of there) {
    const points = piece.map(at);
    const [first, final] = [points[0]?.[0] ?? x0, points.at(-1)?.[0] ?? x0];
    marks.push({
      kind: 'shape',
      points: [...points, [final, foot], [first, foot]],
      color: ACCENT,
      strength: FILL_STRENGTH * opacity,
    });
    line(points, ACCENT, opacity);
  }
  // Where the line on the map has come to; it can run from its end too.
  const end = to < 1 ? there.at(-1)?.at(-1) : from > 0 ? there[0]?.[0] : undefined;
  if (end !== undefined && end[0] === (to < 1 ? to : from)) {
    const [x, y] = at(end);
    const around = Array.from({ length: 12 }, (_, i): Point => {
      const turn = (i * Math.PI) / 6;
      return [x + TIP * Math.cos(turn), y + TIP * Math.sin(turn)];
    });
    marks.push({ kind: 'shape', points: around, color: LIGHT, strength: opacity });
  }
  return marks;
}
