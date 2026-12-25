/**
 * What stands on a picture or a video beside the map: the title, the marking, the scale, north and whose
 * data it is (M2 plan 1.11, T104).
 *
 * @remarks
 * Owns: which of them there are, where they stand and how large, as boxes, lines and texts that a canvas
 * and an SVG picture draw alike (`draw-marks.ts`).
 * Does not own: the map under them (`shared/map-adapter`) or the words (the callers).
 * Runs in: every runtime. No DOM.
 *
 * UNITS: a frame is 1,080 units along its shorter side, whatever its dots, so that the marks take the same
 * part of every size.
 *
 * INVARIANT: the credits are on every frame. The licences of the map data ask for it, so there is no way to
 * leave them out.
 */
import { scaleLengthOf } from '@/shared/lib/index.ts';

const SHORT_SIDE = 1080;
const EDGE = 24;
const PADDING = 14;
const TITLE_PX = 28;
const TEXT_PX = 20;
const CREDIT_PX = 14;
const CREDIT_LINE = 20;
/** A box is as high as this many times its letters. */
const BOX_LINE = 1.8;
const LONGEST_BAR = 220;
const TICK = 10;
const NORTH_WIDTH = 44;
/** From the middle of a line to the foot of its letters, as a part of their size. */
const FOOT = 0.36;

/** The marks look the same in every theme of the application and on every map. */
const DARK = '#10151c';
const LIGHT = '#ffffff';
const DARK_STRENGTH = 0.86;
const LIGHT_STRENGTH = 0.8;

export type Mark =
  | {
      readonly kind: 'box';
      readonly x: number;
      readonly y: number;
      readonly width: number;
      readonly height: number;
      readonly color: string;
      readonly strength: number;
    }
  | { readonly kind: 'line'; readonly points: readonly (readonly [number, number])[] }
  | { readonly kind: 'shape'; readonly points: readonly (readonly [number, number])[] }
  | {
      readonly kind: 'text';
      readonly x: number;
      /** The foot of the letters. */
      readonly y: number;
      readonly text: string;
      readonly size: number;
      readonly isStrong: boolean;
      readonly isMiddle: boolean;
      /** As measured, so that another font keeps to its box. */
      readonly width: number;
      readonly color: string;
    };

export type TextMark = Extract<Mark, { kind: 'text' }>;

export interface Frame {
  readonly widthPx: number;
  readonly heightPx: number;
  readonly title: string | null;
  readonly marking: string | null;
  /** Null leaves out the scale and north. */
  readonly scale: {
    /** Ground metres across one dot of the picture, in its middle. */
    readonly metresPerDot: number;
    readonly bearingDeg: number;
    readonly lengthText: (metres: number) => string;
    readonly north: string;
  } | null;
  readonly credits: readonly string[];
}

/** The width of a text in the units of the frame. */
export type Measure = (text: string, size: number, isStrong: boolean) => number;

/** Dots of the picture to a unit of its marks. */
export const dotsToUnit = ({ widthPx, heightPx }: Pick<Frame, 'widthPx' | 'heightPx'>): number =>
  Math.min(widthPx, heightPx) / SHORT_SIDE;

/** `text` cut between words into lines of at most `width`. */
function wrapped(text: string, width: number, widthOf: (text: string) => number): string[] {
  const lines: string[] = [];
  for (const word of text.split(/\s+/)) {
    const last = lines.at(-1);
    if (last !== undefined && widthOf(`${last} ${word}`) <= width) {
      lines[lines.length - 1] = `${last} ${word}`;
    } else lines.push(word);
  }
  return lines;
}

/** `text`, cut off where it is longer than `width`. */
function cut(text: string, width: number, widthOf: (text: string) => number): string {
  if (widthOf(text) <= width) return text;
  const letters = Array.from(text);
  while (letters.length > 0 && widthOf(`${letters.join('')}…`) > width) letters.pop();
  return `${letters.join('').trimEnd()}…`;
}

/** The marks of `frame`, from the lowest. */
export function frameMarks(frame: Frame, measure: Measure): readonly Mark[] {
  const unit = dotsToUnit(frame);
  const [width, height] = [frame.widthPx / unit, frame.heightPx / unit];
  const marks: Mark[] = [];
  const box = (x: number, y: number, w: number, h: number, isDark = true): void => {
    marks.push({
      kind: 'box',
      x,
      y,
      width: w,
      height: h,
      color: isDark ? DARK : LIGHT,
      strength: isDark ? DARK_STRENGTH : LIGHT_STRENGTH,
    });
  };
  const text = (x: number, y: number, words: string, look: Partial<TextMark> = {}): void => {
    const { size = TEXT_PX, isStrong = false, isMiddle = false, color = LIGHT } = look;
    marks.push({
      kind: 'text',
      x,
      y,
      text: words,
      size,
      isStrong,
      isMiddle,
      color,
      width: measure(words, size, isStrong),
    });
  };

  const widthOfCredit = (words: string): number => measure(words, CREDIT_PX, false);
  const credits = frame.credits.flatMap((each) => wrapped(each, width - 2 * EDGE, widthOfCredit));
  const creditsTop = height - credits.length * CREDIT_LINE;
  box(0, creditsTop, width, height - creditsTop, false);
  for (const [i, line] of credits.entries()) {
    const middle = creditsTop + (i + 0.5) * CREDIT_LINE;
    text(EDGE, middle + FOOT * CREDIT_PX, line, { size: CREDIT_PX, color: DARK });
  }

  /** Below the marking, so that neither covers the other in a narrow picture. */
  let top = EDGE;
  if (frame.marking !== null) {
    const words = cut(frame.marking, width - 2 * EDGE - 2 * PADDING, (part) =>
      measure(part, TEXT_PX, true),
    );
    const w = measure(words, TEXT_PX, true) + 2 * PADDING;
    const h = TEXT_PX * BOX_LINE;
    box((width - w) / 2, 0, w, h);
    text(width / 2, h / 2 + FOOT * TEXT_PX, words, { isStrong: true, isMiddle: true });
    top = h + EDGE / 2;
  }
  if (frame.title !== null) {
    const words = cut(frame.title, width - 2 * EDGE - 2 * PADDING, (part) =>
      measure(part, TITLE_PX, true),
    );
    const h = TITLE_PX * BOX_LINE;
    box(EDGE, top, measure(words, TITLE_PX, true) + 2 * PADDING, h);
    const y = top + h / 2 + FOOT * TITLE_PX;
    text(EDGE + PADDING, y, words, { size: TITLE_PX, isStrong: true });
  }
  if (frame.scale !== null) {
    const { metresPerDot, bearingDeg, lengthText, north } = frame.scale;
    const { metres, widthPx: bar } = scaleLengthOf(metresPerDot * unit, LONGEST_BAR);
    const words = lengthText(metres);
    const h = 64;
    const w = Math.max(bar, measure(words, TEXT_PX, false)) + NORTH_WIDTH + 3 * PADDING;
    const [left, y] = [width - EDGE - w, creditsTop - EDGE / 2 - h];
    box(left, y, w, h);
    const [from, foot] = [left + PADDING, y + h - PADDING];
    text(from + bar / 2, foot - TICK - 6, words, { isMiddle: true });
    marks.push({
      kind: 'line',
      points: [
        [from, foot - TICK],
        [from, foot],
        [from + bar, foot],
        [from + bar, foot - TICK],
      ],
    });
    // The arrow turns with the map; its letter stands at its point.
    const [x, middle] = [width - EDGE - PADDING - NORTH_WIDTH / 2, y + h / 2];
    const turn = (-bearingDeg * Math.PI) / 180;
    const turned = (dx: number, dy: number): readonly [number, number] => [
      x + dx * Math.cos(turn) - dy * Math.sin(turn),
      middle + dx * Math.sin(turn) + dy * Math.cos(turn),
    ];
    marks.push({
      kind: 'shape',
      points: [turned(0, -6), turned(8, 22), turned(0, 16), turned(-8, 22)],
    });
    const [nx, ny] = turned(0, -17);
    text(nx, ny + FOOT * TEXT_PX, north, { isStrong: true, isMiddle: true });
  }
  return marks;
}
