/**
 * Moving the view by call, and between places and pixels (M1 plan 7.2).
 *
 * @remarks
 * Owns: `MapCamera` over the one map.
 * Does not own: input on the canvas (MapLibre's handlers, `index.ts`), the overlays, or the controls
 * that call it (`widgets/map-canvas`).
 * Runs in: Electron renderer.
 */
import type { Geodetic } from '@miltiadis/domain';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { viewOf, type ViewState } from './view.ts';

/** Where the view stands, in full. */
export interface CameraPose {
  readonly center: Geodetic;
  /** For 512-pixel tiles. */
  readonly zoom: number;
  readonly bearingDeg: number;
  readonly pitchDeg: number;
}

/** The view, moved by call. A move is eased, except under "reduce motion", where it jumps. */
export interface MapCamera {
  zoomBy(delta: number): void;
  /** Turns the map: a positive angle puts a bearing further clockwise at the top. 0 ms jumps. */
  rotateBy(deg: number, durationMs?: number): void;
  /** Grid north and true north differ by the convergence: this is true north. */
  resetNorth(): void;
  /** 0 looks straight down; the map takes up to 60. */
  setPitch(deg: number): void;
  /** Centres `p`; without `zoom` the scale stays. */
  flyTo(p: Geodetic, zoom?: number): void;
  /** Shows the whole terrain pack, north up; nothing without one. */
  fitFrame(): void;
  /**
   * Stands at `pose` at once. With `isUnderWay` the call is one step of a longer movement, as a step
   * of a drag is, and no listener of `onMoveEnd` hears of it.
   */
  jumpTo(pose: CameraPose, isUnderWay?: boolean): void;
  /** The view as `jumpTo` takes it. */
  pose(): CameraPose;
  view(): ViewState;
  /** UNITS: `out` is [x, y] in CSS pixels from the north-western corner of the canvas. */
  project(lonDeg: number, latDeg: number, out: Float64Array): void;
  /** UNITS: `out` is [longitude, latitude] in degrees, the longitude within -180 to 180. */
  unproject(xPx: number, yPx: number, out: Float64Array): void;
}

/** The camera of `map`; `frame` gives the box of the terrain pack on it, or null. */
export function createCamera(
  map: MapLibreMap,
  frame: () => [number, number, number, number] | null,
): MapCamera {
  return {
    zoomBy(delta) {
      map.zoomTo(map.getZoom() + delta);
    },
    rotateBy(deg, durationMs) {
      const options = durationMs === undefined ? {} : { duration: durationMs };
      map.rotateTo(map.getBearing() + deg, options);
    },
    resetNorth() {
      map.rotateTo(0);
    },
    setPitch(deg) {
      map.easeTo({ pitch: deg });
    },
    flyTo({ latDeg, lonDeg }, zoom = map.getZoom()) {
      map.easeTo({ center: [lonDeg, latDeg], zoom });
    },
    fitFrame() {
      const box = frame();
      // Straight there: from far out, MapLibre's flight would take seconds.
      if (box !== null) map.fitBounds(box, { bearing: 0, pitch: 0, linear: true });
    },
    jumpTo({ center, zoom, bearingDeg, pitchDeg }, isUnderWay = false) {
      const to = {
        center: [center.lonDeg, center.latDeg] as [number, number],
        zoom,
        bearing: bearingDeg,
        pitch: pitchDeg,
      };
      // MapLibre copies the data onto the events of the movement.
      map.jumpTo(to, isUnderWay ? { isUnderWay: true } : undefined);
    },
    pose() {
      const { lng, lat } = map.getCenter().wrap();
      return {
        center: { latDeg: lat, lonDeg: lng },
        zoom: map.getZoom(),
        bearingDeg: map.getBearing(),
        pitchDeg: map.getPitch(),
      };
    },
    view: () => viewOf(map),
    project(lonDeg, latDeg, out) {
      const { x, y } = map.project([lonDeg, latDeg]);
      out[0] = x;
      out[1] = y;
    },
    unproject(xPx, yPx, out) {
      const { lng, lat } = map.unproject([xPx, yPx]).wrap();
      out[0] = lng;
      out[1] = lat;
    },
  };
}
