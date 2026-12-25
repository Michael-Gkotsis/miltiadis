/**
 * The colours of drawings as colours of the map.
 *
 * @remarks
 * Owns: which token each paint is, and what a line of it is edged with to stand off the ground.
 * Does not own: the values (`shared/ui`, generated from the design tokens).
 * Runs in: Electron renderer.
 */
import { COLORS } from '@/shared/ui/index.ts';
import type { Paint } from '../model/measurement.ts';

/** The colours of the map are the same in every theme. */
const color = COLORS.dark;

/** What a drawing without a colour of its own has. */
export const PLAIN_COLOR = color.accent;

export const PAINT_COLORS: Readonly<Record<Paint, string>> = {
  blue: color['map-friendly'],
  red: color['map-hostile'],
  green: color['map-avenue'],
  orange: color['map-hazard'],
  violet: color['map-key-terrain'],
  yellow: color['map-drawing-yellow'],
  brown: color['map-contour-index'],
  black: color['paper-ink'],
  white: color['map-halo'],
};

const LIGHT_PAINTS: ReadonlySet<Paint | null> = new Set([null, 'yellow', 'white']);

/** The edge of a line: dark round a light colour, the plain one of a measurement too, else light. */
export const edgeOf = (paint: Paint | null): string =>
  LIGHT_PAINTS.has(paint) ? color['paper-ink'] : color['map-halo'];
