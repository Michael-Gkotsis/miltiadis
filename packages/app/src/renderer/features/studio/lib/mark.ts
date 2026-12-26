/**
 * The marks that stand on a picture or a video, as plain data.
 *
 * @remarks
 * Owns: `Mark`, and the colours and measures that all marks share.
 * Does not own: which marks a frame has (`frame-marks.ts`, `chart-marks.ts`) or drawing them (`draw-marks.ts`).
 * Runs in: every runtime. No DOM.
 *
 * UNITS: units of the frame (`frame-marks.ts`).
 */
export type Point = readonly [number, number];

interface Points {
  readonly points: readonly Point[];
  readonly color: string;
  readonly strength: number;
}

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
  | ({ readonly kind: 'line' } & Points)
  | ({ readonly kind: 'shape' } & Points)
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
      readonly strength: number;
    };

export type TextMark = Extract<Mark, { kind: 'text' }>;

/** The width of a text in the units of the frame. */
export type Measure = (text: string, size: number, isStrong: boolean) => number;

/** The marks look the same in every theme of the application and on every map. */
export const DARK = '#10151c';
export const LIGHT = '#ffffff';
export const DARK_STRENGTH = 0.86;
/** From the middle of a line to the foot of its letters, as a part of their size. */
export const FOOT = 0.36;

/** `text`, cut off where it is longer than `width`. */
export function cut(text: string, width: number, widthOf: (text: string) => number): string {
  if (widthOf(text) <= width) return text;
  const letters = Array.from(text);
  while (letters.length > 0 && widthOf(`${letters.join('')}…`) > width) letters.pop();
  return `${letters.join('').trimEnd()}…`;
}
