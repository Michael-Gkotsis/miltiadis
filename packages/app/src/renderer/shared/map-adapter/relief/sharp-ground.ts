/**
 * Keeps the picture on raised ground sharp where it is looked at from a low angle (M2 plan T41; ADR-0073).
 *
 * @remarks
 * Owns: how far the textures of the ground may be blurred where the graphics card does not filter along
 * the ground (anisotropic filtering), and the detail of the aerial photo and of map sheets there.
 * Does not own: trying the card (`shared/graphics`), the textures (MapLibre's painter) or the style
 * (`../style/build-style.ts`).
 * Runs in: Electron renderer.
 *
 * MapLibre asks for the filter and relies on it. A driver may take the request and still not filter: at a
 * low angle roads and photo then lose their detail across the view as well as along it.
 */
import type { Map as MapLibreMap } from 'maplibre-gl';
import { filtersAlongGround } from '../../graphics/index.ts';

/** Halvings of a texture where the card does not filter: more blurs roads, fewer let them flicker. */
const MOST_HALVINGS = 1;

/** How many zooms may stand on the screen, and how many more tiles a low view may take: MapLibre's own. */
const USUAL_DETAIL = [9.314, 3] as const;
/** The photo as fine across the view as from above; from a low angle about twice as many tiles. */
const FULL_DETAIL = [6.5, 20] as const;

/** Keeps the ground of `map` sharp; `isFiltered` tries the card, once, when the ground is first raised. */
export function createSharpGround(
  map: Pick<MapLibreMap, 'painter' | 'getSource' | 'setSourceTileLodParams'>,
  photos: () => readonly string[],
  isFiltered: () => boolean = filtersAlongGround,
): {
  /** After each new style and each new context, which bring sources and a painter of their own. */
  apply(isRaised: boolean): void;
} {
  let hasFilter: boolean | null = null;
  const limited = new WeakSet();
  /** The textures that `painter` makes for the ground from now on are not blurred further. */
  const limit = (painter: MapLibreMap['painter']): void => {
    if (limited.has(painter)) return;
    limited.add(painter);
    const acquire = painter.acquireRTT.bind(painter);
    painter.acquireRTT = (size) => {
      const made = acquire(size);
      const { gl } = painter.context;
      made.texture.bind(gl.LINEAR, gl.CLAMP_TO_EDGE, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameterf(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, MOST_HALVINGS);
      return made;
    };
  };
  return {
    apply(isRaised) {
      if (isRaised) {
        hasFilter ??= isFiltered();
        if (!hasFilter) limit(map.painter);
      }
      const [zooms, ratio] = isRaised ? FULL_DETAIL : USUAL_DETAIL;
      for (const photo of photos()) {
        if (map.getSource(photo) !== undefined) map.setSourceTileLodParams(zooms, ratio, photo);
      }
    },
  };
}
