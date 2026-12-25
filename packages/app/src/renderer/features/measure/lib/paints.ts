/**
 * The colours that drawings are painted with.
 *
 * @remarks
 * Owns: which colour of the map each paint is, and what stands off the ground round it.
 * Does not own: the values (`shared/ui`, generated from the design tokens) or what is painted with them.
 * Runs in: Electron renderer.
 *
 * What paints takes a `Palette`, so that the same drawing can be shown on a map of other colours: that of
 * the map (`paletteOf(map.palette())`), the one of the page (`PAGE`) or the one of files (`FILES`).
 */
import type { MapColor, MapPalette } from '@/shared/map-adapter/index.ts';
import { COLORS, cssColor } from '@/shared/ui/index.ts';
import type { Paint } from '../model/measurement.ts';

export interface Palette {
  /** What a drawing without a colour of its own has. */
  readonly plain: string;
  readonly paints: Readonly<Record<Paint, string>>;
  /** What is written on the map, and what stands round the letters. */
  readonly ink: string;
  readonly halo: string;
  /** The edge of what is light, and of what is dark, on the ground. */
  readonly lightsEdge: string;
  readonly darksEdge: string;
  /** What is chosen, or being joined or bent. */
  readonly chosen: string;
  readonly ring: string;
  readonly ringInk: string;
  /** The paper of a note. */
  readonly note: string;
}

const PAINT_COLORS: Readonly<Record<Paint, MapColor>> = {
  blue: 'map-friendly',
  red: 'map-hostile',
  green: 'map-avenue',
  orange: 'map-hazard',
  violet: 'map-key-terrain',
  yellow: 'map-drawing-yellow',
  brown: 'map-contour-index',
  black: 'map-drawing-black',
  white: 'map-drawing-white',
};

function madeOf(valueOf: (name: MapColor) => string): Palette {
  const paints = Object.entries(PAINT_COLORS).map(([paint, name]) => [paint, valueOf(name)]);
  return {
    plain: valueOf('map-drawing'),
    // SAFETY: the entries of a record with every paint as a key.
    paints: Object.fromEntries(paints) as Record<Paint, string>,
    ink: valueOf('map-ink'),
    halo: valueOf('map-halo'),
    lightsEdge: valueOf('map-edge'),
    darksEdge: valueOf('map-drawing-edge'),
    chosen: valueOf('map-chosen'),
    ring: valueOf('map-key-terrain'),
    ringInk: valueOf('map-key-terrain-ink'),
    note: valueOf('map-note'),
  };
}

const palettes = new WeakMap<MapPalette, Palette>();

/** The paints on a map of these colours; the same object at each call. */
export function paletteOf(colors: MapPalette): Palette {
  let palette = palettes.get(colors);
  if (palette === undefined) {
    palette = madeOf((name) => colors[name]);
    palettes.set(colors, palette);
  }
  return palette;
}

/** For pictures in the page: named to CSS, so that they follow the look by themselves. */
export const PAGE: Palette = madeOf(cssColor);

/** For files that other programs read: the same whatever look is in use. */
export const FILES: Palette = paletteOf(COLORS.dark);

export const colorOf = (paint: Paint | null, { paints, plain }: Palette): string =>
  paint === null ? plain : paints[paint];

const LIGHT_PAINTS: ReadonlySet<Paint | null> = new Set([null, 'yellow', 'white']);

/** The edge of a line: that of a light colour, the plain one of a measurement too, or of a dark one. */
export const edgeOf = (paint: Paint | null, { lightsEdge, darksEdge }: Palette): string =>
  LIGHT_PAINTS.has(paint) ? lightsEdge : darksEdge;
