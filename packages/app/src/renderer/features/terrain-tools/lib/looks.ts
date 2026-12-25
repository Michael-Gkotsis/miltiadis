/**
 * The colours of slopes and of what can be seen (mock-up "Terrain analysis and routes").
 *
 * @remarks
 * Owns: the four classes of slope that are drawn, the classes of a view and of several together, and their
 * colours and patterns.
 * Does not own: drawing them (`shared/map-adapter`) or their words (`../ui`).
 * Runs in: Electron renderer.
 */
import type { ClassLook, ClassPattern } from '@/shared/map-adapter/index.ts';
import { COLORS } from '@/shared/ui/index.ts';

const color = COLORS.dark;

const look = (hex: string, alpha: number, pattern: ClassPattern = 'solid'): ClassLook => {
  const part = (at: number): number => Number.parseInt(hex.slice(at, at + 2), 16) / 255;
  return { color: [part(1), part(3), part(5), alpha], pattern };
};
const NOTHING: ClassLook = { color: [0, 0, 0, 0], pattern: 'solid' };

/** The colour and the pattern of an entry of a legend. */
export interface Swatch {
  readonly color: string;
  readonly pattern: ClassPattern;
  /** Of a solid one in a legend, where shades of one colour must be told apart; the usual one when left out. */
  readonly opacity?: number;
}

/** The drawn classes of slope: from which of the 16 bands on, and the angle there. Flatter is left clear. */
export const SLOPE_CLASSES = [
  { id: 'gentle', fromBand: 3, fromDeg: 6, toDeg: 13, color: color.accent, alpha: 0.4 },
  { id: 'steep', fromBand: 6, fromDeg: 13, toDeg: 24, color: color['map-hazard'], alpha: 0.5 },
  {
    id: 'verySteep',
    fromBand: 9,
    fromDeg: 24,
    toDeg: null,
    color: color['map-blocked'],
    alpha: 0.6,
  },
] as const;

/** By band, 0 to 15. */
export const SLOPE_LOOKS: readonly ClassLook[] = Array.from({ length: 16 }, (_, band) => {
  const found = SLOPE_CLASSES.findLast(({ fromBand }) => band >= fromBand);
  return found === undefined ? NOTHING : look(found.color, found.alpha);
});

export const VIEW_SWATCHES = {
  seen: { color: color['map-viewshed'], pattern: 'solid' },
  marginal: { color: color['map-hazard'], pattern: 'dots' },
  // Lighter than on the map: the card is dark.
  hidden: { color: color.muted, pattern: 'stripes' },
  unknown: { color: color['paper-ink'], pattern: 'solid' },
} as const satisfies Readonly<Record<string, Swatch>>;

/** How strongly the map draws each class, at the strength it was designed for; `several`: seen by some of several places. */
export const ALPHAS = {
  seen: 0.5,
  marginal: 0.85,
  hidden: 0.6,
  unknown: 0.3,
  several: 0.7,
} as const;

/** By class of a view: seen, marginal, hidden, unknown. */
export const viewLooks = (hasDeadGround: boolean): readonly ClassLook[] => [
  look(VIEW_SWATCHES.seen.color, ALPHAS.seen),
  look(VIEW_SWATCHES.marginal.color, ALPHAS.marginal, 'dots'),
  hasDeadGround ? look(color['map-dead-ground'], ALPHAS.hidden, 'stripes') : NOTHING,
  look(VIEW_SWATCHES.unknown.color, ALPHAS.unknown),
];

/** How much of several places sees a cell, from the fewest to the most. */
export const SEEN_SWATCHES = {
  few: { color: color['map-seen-few'], pattern: 'solid', opacity: 1 },
  some: { color: color['map-seen-some'], pattern: 'solid', opacity: 1 },
  many: { color: color['map-seen-many'], pattern: 'solid', opacity: 1 },
  most: { color: color['map-seen-most'], pattern: 'solid', opacity: 1 },
} as const satisfies Readonly<Record<string, Swatch>>;
export type SeenShade = keyof typeof SEEN_SWATCHES;

/** By class of an exposure: the shade of each step, then uncertain, hidden from all, not known. */
export const exposureLooks = (
  shades: readonly SeenShade[],
  hasDeadGround: boolean,
): readonly ClassLook[] => [
  ...shades.map((shade) => look(SEEN_SWATCHES[shade].color, ALPHAS.several)),
  ...viewLooks(hasDeadGround).slice(1),
];
