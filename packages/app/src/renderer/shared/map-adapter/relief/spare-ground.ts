/**
 * Keeps a few textures of the raised ground ready for the next movement (M2 plan T41; ADR-0073).
 *
 * @remarks
 * Owns: how many textures that no tile of the ground holds are there when the map comes to rest.
 * Does not own: making them or freeing the ones in use (MapLibre's painter).
 * Runs in: Electron renderer, main thread.
 *
 * MapLibre frees every spare texture at the end of a frame at rest. The next turn of the wheel then makes
 * new ones, several in one frame, and that frame is late.
 */
import type { Map as MapLibreMap } from 'maplibre-gl';

/** Spare textures: as many as one frame of a zoom takes at once. About 22 MB of graphics memory each. */
export const SPARES = 4;

const kept = new WeakSet();

/** From now on the painter of `map` has {@link SPARES} ready whenever it rests on raised ground. */
export function keepSpareGround(
  map: Pick<MapLibreMap, 'painter' | 'terrain' | 'getTerrain'>,
): void {
  const { painter } = map;
  if (kept.has(painter)) return;
  kept.add(painter);
  const clear = painter.clearRTTPool.bind(painter);
  const destroy = painter.destroyRTTResources.bind(painter);
  // MapLibre calls it at the end of each frame at rest, when making a texture holds up nobody.
  painter.clearRTTPool = () => {
    const spares = painter._rttObjectRecyclePool.splice(0, SPARES);
    clear();
    if (map.getTerrain() !== null) {
      // As MapLibre sizes a texture of the ground.
      const size = map.terrain.tileManager.tileSize * map.terrain.qualityFactor;
      while (spares.length < SPARES) spares.push(painter.acquireRTT(size));
    }
    painter._rttObjectRecyclePool.push(...spares);
  };
  painter.destroyRTTResources = () => {
    clear();
    destroy();
    clear();
  };
}
