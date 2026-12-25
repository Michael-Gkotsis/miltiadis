/**
 * The striped and dotted fills as small pictures that repeat over an area (ADR-0074).
 *
 * @remarks
 * Owns: their names and their pixels.
 * Does not own: giving them to the map, which asks by name (`shared/map-adapter`).
 * Runs in: Electron renderer, without the DOM.
 */
import type { OverlayPicture } from '@/shared/map-adapter/index.ts';
import { PAINTS, type Paint } from '../model/measurement.ts';
import type { Fill } from '../model/look.ts';
import { PAINT_COLORS, PLAIN_COLOR } from './paints.ts';

type Pattern = Exclude<Fill, 'none' | 'even'>;

const NAME = 'drawing-fill';
const SIDE_PX = 24;
/** Two pixels of the picture to one of the screen, so that a stripe is smooth. */
const PIXEL_RATIO = 2;
const STRIPE_PX = 2.6;
const DOT_PX = 3.4;

/** The name that the map asks for the fill `pattern` in `paint` by. */
export const fillPictureOf = (pattern: Pattern, paint: Paint | null): string =>
  `${NAME}/${pattern}/${paint ?? 'plain'}`;

/** How far a place is from the middle of the nearest of the lines that run up to the right. */
function fromStripe(x: number, y: number): number {
  const along = (((x + y) % SIDE_PX) + SIDE_PX) % SIDE_PX;
  // The lines lie at SIDE_PX / 2 and, by the repeating, at that distance from each other.
  return Math.abs(along - SIDE_PX / 2) / Math.SQRT2;
}

/** How much of the pixel in the middle of `x`, `y` is painted, 0 to 1. */
function shareOf(pattern: Pattern, x: number, y: number): number {
  if (pattern === 'dots') {
    const middle = SIDE_PX / 2;
    return DOT_PX + 0.5 - Math.hypot(x - middle, y - middle);
  }
  const one = fromStripe(x, y);
  const away = pattern === 'crossed' ? Math.min(one, fromStripe(SIDE_PX - x, y)) : one;
  return STRIPE_PX / 2 + 0.5 - away;
}

/** The picture of that name, or `null` where it is none of these. */
export function fillPicture(name: string): OverlayPicture | null {
  const [head, pattern, paintName] = name.split('/');
  if (head !== NAME) return null;
  if (pattern !== 'stripes' && pattern !== 'crossed' && pattern !== 'dots') return null;
  const paint = PAINTS.find((each) => each === paintName);
  const color = paint === undefined ? PLAIN_COLOR : PAINT_COLORS[paint];
  const [red, green, blue] = [1, 3, 5].map((at) => Number.parseInt(color.slice(at, at + 2), 16));
  const data = new Uint8Array(SIDE_PX * SIDE_PX * 4);
  for (let y = 0; y < SIDE_PX; y += 1) {
    for (let x = 0; x < SIDE_PX; x += 1) {
      const share = Math.min(1, Math.max(0, shareOf(pattern, x + 0.5, y + 0.5)));
      data.set([red ?? 0, green ?? 0, blue ?? 0, Math.round(share * 255)], (y * SIDE_PX + x) * 4);
    }
  }
  return { width: SIDE_PX, height: SIDE_PX, data, pixelRatio: PIXEL_RATIO };
}
