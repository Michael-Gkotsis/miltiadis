/**
 * What the map looks at, as plain numbers (M1 plan 7.2).
 *
 * @remarks
 * Owns: `ViewState`, read from the map or worked out for a view that no map shows yet (`viewFrom`), roughly the
 * ground of a picture that need not be exact (`groundSeen`), and the size of the world in metres and pixels.
 * Does not own: moving the view (`camera.ts`).
 * Runs in: Electron renderer.
 */
import { MercatorCoordinate, type Map as MapLibreMap } from 'maplibre-gl';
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

/** Ground metres along a side of the map tile z/x/y, at its middle. */
export const tileSideM = ([z, , y]: readonly [z: number, x: number, y: number]): number =>
  EQUATOR_M / 2 ** z / Math.cosh(Math.PI * (1 - (2 * (y + 0.5)) / 2 ** z));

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

/** MapLibre's camera stands 1.5 heights of the canvas from the middle of the view. */
export const CAMERA_HEIGHTS = 1.5;
const RADIANS = Math.PI / 180;
/** MapLibre takes the ground of a tilted view up to a little below the horizon: so far, and no further. */
const HORIZON_SHARE = 0.85;
const HORIZON_DEG = 89.25;

/**
 * What a map of `size` sees from `pose`, as `viewOf` says it of a map that stands there. The ground is taken as
 * flat, at the height of the middle of the view.
 *
 * UNITS: `size` in CSS pixels.
 */
export function viewFrom(
  { center, zoom, bearingDeg, pitchDeg }: CameraPose,
  { width, height }: { readonly width: number; readonly height: number },
): ViewState {
  const far = CAMERA_HEIGHTS * height;
  const [pitch, bearing] = [pitchDeg * RADIANS, bearingDeg * RADIANS];
  const horizon =
    far *
    Math.min(
      Math.tan(Math.PI / 2 - pitch) * HORIZON_SHARE,
      Math.tan(HORIZON_DEG * RADIANS - pitch),
    );
  const middle = MercatorCoordinate.fromLngLat([center.lonDeg, center.latDeg]);
  const world = WORLD_PX * 2 ** zoom;
  const corners = [Math.min(height / 2, horizon), -height / 2].flatMap((up) => {
    // How many times further than the middle of the view the ground of this row is.
    const times = (far * Math.cos(pitch)) / (far * Math.cos(pitch) - up * Math.sin(pitch));
    const ahead = times * (far * Math.sin(pitch) + up * Math.cos(pitch)) - far * Math.sin(pitch);
    return [-width / 2, width / 2].map((side) => {
      const [right, forward] = [times * side, ahead];
      const east = right * Math.cos(bearing) + forward * Math.sin(bearing);
      const south = right * Math.sin(bearing) - forward * Math.cos(bearing);
      return new MercatorCoordinate(middle.x + east / world, middle.y + south / world).toLngLat();
    });
  });
  const [lons, lats] = [corners.map(({ lng }) => lng), corners.map(({ lat }) => lat)];
  return {
    west: Math.min(...lons),
    south: Math.min(...lats),
    east: Math.max(...lons),
    north: Math.max(...lats),
    zoom,
    bearingDeg,
    pitchDeg,
    metresPerPixel: metresPerPixelAt(center.latDeg, zoom),
  };
}
