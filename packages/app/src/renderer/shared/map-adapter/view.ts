/**
 * What the map looks at, as plain numbers (M1 plan 7.2).
 *
 * @remarks
 * Owns: `ViewState` and reading it from the map, and the size of the world in metres and pixels.
 * Does not own: moving the view (`camera.ts`).
 * Runs in: Electron renderer.
 */
import type { Map as MapLibreMap } from 'maplibre-gl';

export interface ViewState {
  /** The box in view, degrees. */
  readonly west: number;
  readonly south: number;
  readonly east: number;
  readonly north: number;
  /** For 512-pixel tiles. */
  readonly zoom: number;
  readonly bearingDeg: number;
  readonly pitchDeg: number;
  /** Ground metres across one CSS pixel at the centre. */
  readonly metresPerPixel: number;
}

/** The equator of WGS 84 in metres, and the pixels of the world at zoom 0. */
export const EQUATOR_M = 40_075_016.686;
export const WORLD_PX = 512;

export function viewOf(map: MapLibreMap): ViewState {
  const bounds = map.getBounds();
  const zoom = map.getZoom();
  const latitude = (map.getCenter().lat * Math.PI) / 180;
  return {
    west: bounds.getWest(),
    south: bounds.getSouth(),
    east: bounds.getEast(),
    north: bounds.getNorth(),
    zoom,
    bearingDeg: map.getBearing(),
    pitchDeg: map.getPitch(),
    metresPerPixel: (EQUATOR_M * Math.cos(latitude)) / (WORLD_PX * 2 ** zoom),
  };
}
