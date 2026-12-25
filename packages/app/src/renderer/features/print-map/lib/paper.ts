/**
 * What the parts of a printed page draw with: millimetres of paper, ink and letters.
 *
 * @remarks
 * Owns: the letters, lines and colours that every part of a page shares, and fitting a text to its room.
 * Does not own: the size of the paper (`print/sheet-layout.ts` of the domain) or what a part shows.
 * Runs in: every runtime. No DOM.
 *
 * UNITS: every length is in millimetres of paper, which is the unit of the page's `viewBox`.
 */
import { svg, type SvgNode } from '@/shared/lib/index.ts';

/** On paper everything around the map is black on white, in every theme of the application. */
export const INK = '#111111';
export const FAINT_INK = '#555555';
export const PAPER = '#ffffff';

/** UNITS: mm. The letters of a page; 2.4 mm are nearly 7 points. */
export const LETTER = { title: 5.4, strong: 3, figure: 3.3, text: 2.4, small: 2.1, credit: 1.8 };

export const mmOf = (um: number): number => um / 1000;

interface TextLook {
  readonly size?: number;
  readonly weight?: 400 | 600 | 700;
  readonly anchor?: 'start' | 'middle' | 'end';
  readonly fill?: string;
  /** Degrees clockwise, around the place of the text. */
  readonly turnDeg?: number;
}

/** A line of text whose base line starts, ends or has its middle at a place. */
export function textAt(x: number, y: number, text: string, look: TextLook = {}): SvgNode {
  const { size = LETTER.text, weight, anchor, fill, turnDeg } = look;
  return svg(
    'text',
    {
      x,
      y,
      'font-size': size,
      'font-weight': weight,
      'text-anchor': anchor,
      fill,
      transform:
        turnDeg === undefined ? undefined : `rotate(${[turnDeg, x, y].map(String).join(' ')})`,
    },
    { text },
  );
}

/** Of its size, how wide a letter is on average in Inter, Greek or Latin, a little generously. */
const WIDTH_OF_LETTER = 0.56;
export const widthOf = (text: string, size: number): number => text.length * size * WIDTH_OF_LETTER;

/** `text` in smaller letters where it is too long for `width`, and cut off where that is not enough. */
export function fitted(
  text: string,
  width: number,
  size: number,
  least: number = LETTER.credit,
): { readonly text: string; readonly size: number } {
  const smaller = Math.max(least, Math.min(size, (size * width) / widthOf(text, size)));
  if (widthOf(text, smaller) <= width + 0.001) return { text, size: smaller };
  const count = Math.floor(width / (smaller * WIDTH_OF_LETTER));
  return { text: `${text.slice(0, count - 1).trimEnd()}…`, size: smaller };
}

/** `text` in lines of at most `width`, cut between words. */
export function wrapped(text: string, width: number, size: number): readonly string[] {
  const lines: string[] = [];
  for (const word of text.split(/\s+/)) {
    const longer = `${lines.at(-1) ?? ''} ${word}`.trim();
    if (lines.length > 0 && widthOf(longer, size) <= width) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

type Place = readonly [x: number, y: number];

export function lineBetween(
  [x1, y1]: Place,
  [x2, y2]: Place,
  width: number,
  stroke = INK,
): SvgNode {
  return svg('line', { x1, y1, x2, y2, stroke, 'stroke-width': width });
}
