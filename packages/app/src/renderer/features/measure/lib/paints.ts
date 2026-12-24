/**
 * The colours of drawings as colours of the map.
 *
 * @remarks
 * Owns: which token each paint is.
 * Does not own: the values (`shared/ui`, generated from the design tokens).
 * Runs in: Electron renderer.
 */
import { COLORS } from '@/shared/ui/index.ts';
import type { Paint } from '../model/measurement.ts';

/** The colours of the map are the same in every theme. */
const color = COLORS.dark;

export const PAINT_COLORS: Readonly<Record<Paint, string>> = {
  blue: color['map-friendly'],
  red: color['map-hostile'],
  green: color['map-avenue'],
  orange: color['map-hazard'],
  violet: color['map-key-terrain'],
};
