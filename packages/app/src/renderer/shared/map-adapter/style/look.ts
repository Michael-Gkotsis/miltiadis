/**
 * What the map style takes from the design tokens: colours by token name and label sizes.
 *
 * @remarks
 * Owns: the names of the colours and the label sizes of the style.
 * Does not own: their values: the caller passes the tokens of the theme (`shared/ui`, generated
 * from `docs/design/tokens/tokens.json`), so the map holds no literal colour or type size.
 * Runs in: Electron renderer.
 */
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
  | 'map-label'
  | 'map-label-relief'
  | 'map-halo'
  | 'paper-ink'
  | 'workspace';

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
