/**
 * The colours that drawings are painted with.
 *
 * @remarks
 * Owns: which colour of the map each paint is, and what stands off the ground round it.
 * Does not own: the values (`shared/ui`, generated from the design tokens) or what is painted with them.
 * Runs in: Electron renderer.
 *
 * What paints takes a `Palette`, so that the same drawing can be shown on a map of other colours. This is
 * the one place of the slice that says which map that is today.
 */
import { COLORS } from '@/shared/ui/index.ts';
import type { Paint } from '../model/measurement.ts';

export type MapColors = Readonly<Record<keyof typeof COLORS.dark, string>>;

export interface Palette {
  /** What a drawing without a colour of its own has. */
  readonly plain: string;
  readonly paints: Readonly<Record<Paint, string>>;
  /** What is written on the map, and the edge of what is light. */
  readonly ink: string;
  /** The edge of what is dark. */
  readonly light: string;
  /** What is chosen, or being joined or bent. */
  readonly chosen: string;
  readonly ring: string;
  readonly ringInk: string;
  /** The paper of a note. */
  readonly note: string;
}

const paletteOf = (color: MapColors): Palette => ({
  plain: color.accent,
  paints: {
    blue: color['map-friendly'],
    red: color['map-hostile'],
    green: color['map-avenue'],
    orange: color['map-hazard'],
    violet: color['map-key-terrain'],
    yellow: color['map-drawing-yellow'],
    brown: color['map-contour-index'],
    black: color['paper-ink'],
    white: color['map-halo'],
  },
  ink: color['paper-ink'],
  light: color['map-halo'],
  chosen: color.info,
  ring: color['map-key-terrain'],
  ringInk: color['map-key-terrain-ink'],
  note: color['map-note'],
});

/** The colours of the map, which are the same in every theme. */
export const MAP_COLORS: MapColors = COLORS.dark;
export const PALETTE: Palette = paletteOf(MAP_COLORS);

export const colorOf = (paint: Paint | null, { paints, plain }: Palette): string =>
  paint === null ? plain : paints[paint];

const LIGHT_PAINTS: ReadonlySet<Paint | null> = new Set([null, 'yellow', 'white']);

/** The edge of a line: dark round a light colour, the plain one of a measurement too, else light. */
export const edgeOf = (paint: Paint | null, { ink, light }: Palette): string =>
  LIGHT_PAINTS.has(paint) ? ink : light;
