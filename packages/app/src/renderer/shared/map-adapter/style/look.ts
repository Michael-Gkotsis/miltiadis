/**
 * What the map draws with: colours by token name, label sizes and the font.
 *
 * @remarks
 * Owns: the names of the colours and the label sizes of the style, and its one font stack.
 * Does not own: their values: the caller passes the tokens of the theme (`shared/ui`, generated
 * from `docs/design/tokens/tokens.json`), so the map holds no literal colour or type size.
 * Runs in: Electron renderer.
 */
import type { COLORS } from '../../ui/index.ts';

/**
 * The one font stack of the map, so that one glyph atlas serves every label (PERF-FLY-08). No font
 * is called "Inter Medium": MapLibre reads the weight from that name, and the canvas draws with the
 * bundled "Inter".
 */
export const MAP_FONT: readonly string[] = ['Inter Medium', 'Inter'];

/** A colour of the map: every token of that name (`map-ground`, `map-ink`). */
export type MapColor = Extract<keyof typeof COLORS.dark, `map-${string}`>;

export type MapPalette = Readonly<Record<MapColor, string>>;

/** Label sizes in CSS pixels, by how large the thing named is. */
export interface MapTextPx {
  /** Cities, towns and villages. */
  readonly large: number;
  /** Hamlets. */
  readonly medium: number;
  /** Summits, localities and roads. */
  readonly small: number;
  /** Heights along contour lines. */
  readonly line: number;
}

/**
 * What is drawn on the map in its colours: made again whenever they change, so it holds none of them
 * itself.
 */
export type InColors<T> = T | ((palette: MapPalette) => T);

export const inColors = <T extends object>(of: InColors<T>, palette: MapPalette): T =>
  typeof of === 'function' ? of(palette) : of;

export interface MapLook {
  readonly palette: MapPalette;
  readonly textPx: MapTextPx;
  /** The brightest that a picture of the ground gets, 0 to 1; as it was taken when left out. */
  readonly imageryLight?: number;
}
