/**
 * The colours of slopes and of what can be seen (mock-up "Terrain analysis and routes").
 *
 * @remarks
 * Owns: the four classes of slope that are drawn, the classes of a view and of several together, and their
 * colours, by name, and patterns.
 * Does not own: drawing them (`shared/map-adapter`) or their words (`../ui`).
 * Runs in: Electron renderer.
 */
import type { ClassLook, ClassPattern, MapPalette } from '@/shared/map-adapter/index.ts';
import type { ColorToken } from '@/shared/ui/index.ts';

const look = (hex: string, alpha: number, pattern: ClassPattern = 'solid'): ClassLook => {
  const part = (at: number): number => Number.parseInt(hex.slice(at, at + 2), 16) / 255;
  return { color: [part(1), part(3), part(5), alpha], pattern };
};
const NOTHING: ClassLook = { color: [0, 0, 0, 0], pattern: 'solid' };

/** The colour and the pattern of an entry of a legend. */
export interface Swatch {
  readonly color: ColorToken;
  readonly pattern: ClassPattern;
  /** Of a solid one in a legend, where shades of one colour must be told apart; the usual one when left out. */
  readonly opacity?: number;
}

/** The drawn classes of slope: from which of the 16 bands on, and the angle there. Flatter is left clear. */
export const SLOPE_CLASSES = [
  { id: 'gentle', fromBand: 3, fromDeg: 6, toDeg: 13, color: 'map-slope-gentle', alpha: 0.4 },
  { id: 'steep', fromBand: 6, fromDeg: 13, toDeg: 24, color: 'map-slope-steep', alpha: 0.5 },
  {
    id: 'verySteep',
    fromBand: 9,
    fromDeg: 24,
    toDeg: null,
    color: 'map-slope-very-steep',
    alpha: 0.6,
  },
] as const;

/** By band, 0 to 15. */
export const slopeLooks = (palette: MapPalette): readonly ClassLook[] =>
  Array.from({ length: 16 }, (_, band) => {
    const found = SLOPE_CLASSES.findLast(({ fromBand }) => band >= fromBand);
    return found === undefined ? NOTHING : look(palette[found.color], found.alpha);
  });

export const VIEW_SWATCHES = {
  seen: { color: 'map-viewshed', pattern: 'solid' },
  marginal: { color: 'map-hazard', pattern: 'dots' },
  // Not that of the map, which has to stand off the ground: this one stands off a card.
  hidden: { color: 'muted', pattern: 'stripes' },
  /** Of what only an estimated building or tree hides: the look of what is hidden, but broken. */
  probablyHidden: { color: 'muted', pattern: 'broken-stripes' },
  unknown: { color: 'map-ink', pattern: 'solid' },
} as const satisfies Readonly<Record<string, Swatch>>;

/** How strongly the map draws each class, at the strength it was designed for; `several`: seen by some of several places. */
export const ALPHAS = {
  seen: 0.5,
  marginal: 0.85,
  hidden: 0.6,
  probablyHidden: 0.6,
  unknown: 0.3,
  several: 0.7,
} as const;

/** By class of a view: seen, marginal, hidden, unknown, probably hidden. */
export const viewLooks =
  (hasDeadGround: boolean) =>
  (palette: MapPalette): readonly ClassLook[] => [
    look(palette[VIEW_SWATCHES.seen.color], ALPHAS.seen),
    look(palette[VIEW_SWATCHES.marginal.color], ALPHAS.marginal, 'dots'),
    hasDeadGround ? look(palette['map-dead-ground'], ALPHAS.hidden, 'stripes') : NOTHING,
    look(palette[VIEW_SWATCHES.unknown.color], ALPHAS.unknown),
    hasDeadGround
      ? look(palette['map-dead-ground'], ALPHAS.probablyHidden, 'broken-stripes')
      : NOTHING,
  ];

/** How much of several places sees a cell, from the fewest to the most. */
export const SEEN_SWATCHES = {
  few: { color: 'map-seen-few', pattern: 'solid', opacity: 1 },
  some: { color: 'map-seen-some', pattern: 'solid', opacity: 1 },
  many: { color: 'map-seen-many', pattern: 'solid', opacity: 1 },
  most: { color: 'map-seen-most', pattern: 'solid', opacity: 1 },
} as const satisfies Readonly<Record<string, Swatch>>;
export type SeenShade = keyof typeof SEEN_SWATCHES;

/** By class of an exposure: the shade of each step, then uncertain, hidden from all, not known, probably hidden. */
export const exposureLooks =
  (shades: readonly SeenShade[], hasDeadGround: boolean) =>
  (palette: MapPalette): readonly ClassLook[] => [
    ...shades.map((shade) => look(palette[SEEN_SWATCHES[shade].color], ALPHAS.several)),
    ...viewLooks(hasDeadGround)(palette).slice(1),
  ];
