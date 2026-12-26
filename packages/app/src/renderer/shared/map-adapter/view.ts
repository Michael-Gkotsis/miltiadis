/**
 * What the map looks at, as plain numbers (M1 plan 7.2).
 *
 * @remarks
 * Owns: `ViewState` and reading it from the map, the ground that a picture shows, and the size of the world in metres and pixels.
 * Does not own: moving the view (`camera.ts`).
 * Runs in: Electron renderer.
 */
import type { Map as MapLibreMap } from 'maplibre-gl';
import type { CameraPose } from './camera.ts';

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

/** Ground metres across one CSS pixel at a latitude. */
export const metresPerPixelAt = (latDeg: number, zoom: number): number =>
  (EQUATOR_M * Math.cos((latDeg * Math.PI) / 180)) / (WORLD_PX * 2 ** zoom);

/** What a picture shows of the ground, roughly. */
export type SeenGround = Pick<ViewState, 'west' | 'south' | 'east' | 'north' | 'zoom'>;

/** How many times as far as straight down a tilted camera sees, at the pitches that the map takes. */
const TILTED_REACH = 4;

/**
 * The box of what a camera at `pose` sees in a picture of `size`, however it is turned; never too small.
 *
 * UNITS: `size` in CSS pixels.
 */
export function groundSeen(
  { center, zoom, pitchDeg }: CameraPose,
  { width, height }: { readonly width: number; readonly height: number },
): SeenGround {
  const { latDeg, lonDeg } = center;
  const reachM =
    (Math.hypot(width, height) / 2) *
    metresPerPixelAt(latDeg, zoom) *
    (pitchDeg === 0 ? 1 : TILTED_REACH);
  const northDeg = (reachM / EQUATOR_M) * 360;
  const eastDeg = northDeg / Math.cos((latDeg * Math.PI) / 180);
  return {
    west: lonDeg - eastDeg,
    south: latDeg - northDeg,
    east: lonDeg + eastDeg,
    north: latDeg + northDeg,
    zoom,
  };
}

export function viewOf(map: MapLibreMap): ViewState {
  const bounds = map.getBounds();
  const zoom = map.getZoom();
  return {
    west: bounds.getWest(),
    south: bounds.getSouth(),
    east: bounds.getEast(),
    north: bounds.getNorth(),
    zoom,
    bearingDeg: map.getBearing(),
    pitchDeg: map.getPitch(),
    metresPerPixel: metresPerPixelAt(map.getCenter().lat, zoom),
  };
}
