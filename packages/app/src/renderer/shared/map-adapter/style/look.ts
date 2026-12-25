/**
 * What the map draws with: colours by token name, label sizes and the font.
 *
 * @remarks
 * Owns: the names of the colours and the label sizes of the style, and its one font stack.
 * Does not own: their values: the caller passes the tokens of the theme (`shared/ui`, generated
 * from `docs/design/tokens/tokens.json`), so the map holds no literal colour or type size.
 * Runs in: Electron renderer.
 */
/**
 * The one font stack of the map, so that one glyph atlas serves every label (PERF-FLY-08). No font
 * is called "Inter Medium": MapLibre reads the weight from that name, and the canvas draws with the
 * bundled "Inter".
 */
export const MAP_FONT: readonly string[] = ['Inter Medium', 'Inter'];

export type MapColor =
  | 'map-ground'
  | 'map-wood'
  | 'map-scrub'
  | 'map-field'
  | 'map-built'
  | 'map-rock'
  | 'map-sand'
  | 'map-wetland'
  | 'map-water'
  | 'map-water-ink'
  | 'map-road'
  | 'map-road-casing'
  | 'map-track'
  | 'map-building'
  | 'map-contour'
  | 'map-contour-index'
  | 'map-contour-ink'
  | 'map-friendly'
  | 'map-hostile'
  | 'map-key-terrain'
  | 'map-hazard-ink'
  | 'map-label'
  | 'map-label-relief'
  | 'map-halo'
  | 'map-ink'
  | 'map-relief-light'
  | 'map-relief-shade'
  | 'map-relief-accent'
  | 'map-outside'
  | 'success'
  | 'accent'
  | 'danger';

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

export interface MapLook {
  readonly palette: MapPalette;
  readonly textPx: MapTextPx;
}
