/**
 * The style of the map for paper (`docs/plans/map-print.md` section 4).
 *
 * @remarks
 * Owns: what a printed map draws otherwise than the screen: stronger contours between the index contours,
 * blank paper outside the packs, and weaker hills when asked for.
 * Does not own: the style (`build-style.ts`) or the size of lines and letters (`grown.ts`).
 * Runs in: Electron renderer.
 *
 * On paper a hill shade that is light on the screen comes out dark, and a thin pale line is lost. The dark
 * cover of the ground outside the packs would cost a sheet full of ink and say nothing.
 */
import type { LayerSpecification } from 'maplibre-gl';

/** The look for paper. */
export interface PaperLook {
  /** For a printer that prints dark. */
  readonly hasLighterHills: boolean;
}

/** Of what the screen has. */
const LIGHTER_HILLS = 0.45;
const FINE_CONTOUR_OPACITY = 0.85;
const BLANK = '#ffffff';

/** `layers` as a printed map draws them. */
export const forPaper = (
  layers: readonly LayerSpecification[],
  { hasLighterHills }: PaperLook,
): LayerSpecification[] =>
  layers.map((layer) => {
    if (layer.type === 'line' && layer.id === 'contour_5') {
      return { ...layer, paint: { ...layer.paint, 'line-opacity': FINE_CONTOUR_OPACITY } };
    }
    if (layer.type === 'fill' && layer.id === 'frame-outside') {
      return { ...layer, paint: { ...layer.paint, 'fill-color': BLANK } };
    }
    if (layer.type === 'line' && layer.id === 'frame-edge') {
      return { ...layer, paint: { ...layer.paint, 'line-color': BLANK } };
    }
    if (layer.type !== 'hillshade' || !hasLighterHills) return layer;
    const strength = layer.paint?.['hillshade-exaggeration'];
    if (typeof strength !== 'number') return layer;
    return {
      ...layer,
      paint: { ...layer.paint, 'hillshade-exaggeration': strength * LIGHTER_HILLS },
    };
  });
