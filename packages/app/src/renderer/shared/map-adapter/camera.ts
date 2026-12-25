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
import type { Relief } from './relief/relief.ts';
import { viewOf, WORLD_PX, type ViewState } from './view.ts';

/** Where the view stands, in full. */
export interface CameraPose {
  readonly center: Geodetic;
  /** For 512-pixel tiles. */
  readonly zoom: number;
  readonly bearingDeg: number;
  readonly pitchDeg: number;
  /** How many times its height the ground is raised; null for the flat map. */
  readonly relief: number | null;
  /**
   * The height of the middle of the view, before the ground is raised so many times; null on the flat map.
   *
   * UNITS: m.
   */
  readonly centerHeightM?: number | null;
  /**
   * Holds the middle at that height, for a movement that is given step by step: otherwise it lies on the
   * ground, and the camera goes up and down with every hill. A drag, the wheel or a key of the map ends it.
   */
  readonly isHeightHeld?: boolean;
}

/** The view, moved by call. A move is eased, except under "reduce motion", where it jumps. */
export interface MapCamera {
  zoomBy(delta: number): void;
  /** Turns the map: a positive angle puts a bearing further clockwise at the top. 0 ms jumps. */
  rotateBy(deg: number, durationMs?: number): void;
  /** Grid north and true north differ by the convergence: this is true north. */
  resetNorth(): void;
  /** 0 looks straight down; the flat map takes up to 60, the raised one up to 80. */
  setPitch(deg: number): void;
  /** Centres `p`; without `zoom` the scale stays. */
  flyTo(p: Geodetic, zoom?: number): void;
  /** Shows the whole terrain pack, north up; nothing without one. */
  fitFrame(): void;
  /** Shows all of a box in degrees, turned and tilted as the map is; a small one from no nearer than usual. */
  fitBox(box: { west: number; south: number; east: number; north: number }): void;
  /**
   * Stands at `pose` at once. With `isUnderWay` the call is one step of a longer movement, as a step
   * of a drag is, and no listener of `onMoveEnd` hears of it.
   */
  jumpTo(pose: CameraPose, isUnderWay?: boolean): void;
  /** The view as `jumpTo` takes it; a pack without heights is flat. */
  pose(): CameraPose;
  view(): ViewState;
  /**
   * UNITS: `out` is [x, y] in CSS pixels from the north-western corner of the canvas; far off it for a
   * place behind the camera of a tilted map, which is on no part of the picture.
   */
  project(lonDeg: number, latDeg: number, out: Float64Array): void;
  /**
   * The pixels of the line through `places`, which follows the ground when it is raised; null for a place
   * behind the camera. On the flat map these are the pixels of the places alone.
   */
  projectPath(places: readonly Geodetic[]): readonly (readonly [number, number] | null)[];
  /** UNITS: `out` is [longitude, latitude] in degrees, the longitude within -180 to 180. */
  unproject(xPx: number, yPx: number, out: Float64Array): void;
}

/** What `project` answers for a place behind the camera. */
const BEHIND_PX = -100_000;
/** MapLibre's camera stands 1.5 heights of the canvas from the middle of the view. */
const CAMERA_HEIGHTS = 1.5;
/** Nearer to the camera than this part of its distance, a place counts as behind it. */
const NEAR = 0.05;
/** The pixels between two places at which a line on the raised ground is looked up. */
const STEP_PX = 12;
const MOST_STEPS = 64;
/** The room round a box that is shown whole: the tools and the cards stand along the edges. */
const FIT_PADDING_PX = 90;
/** About 1:6,000: a marker alone is shown with the ground round it. */
const FIT_ZOOM = 15;

/**
 * Holds the middle of the view where `pose` has it, or on the ground; gives what a jump of `map` needs.
 * `times` is how the ground of `map` is raised, which is null without a pack, whatever the pose asks for.
 */
export function holdHeight(
  map: Pick<MapLibreMap, 'setCenterClampedToGround'>,
  { centerHeightM = null, isHeightHeld = false }: CameraPose,
  times: number | null,
): { readonly elevation?: number } {
  const isHeld = isHeightHeld && times !== null && centerHeightM !== null;
  map.setCenterClampedToGround(!isHeld);
  return isHeld ? { elevation: centerHeightM * times } : {};
}

/** The camera of `map`; `frame` gives the box of the terrain pack on it, or null, and `relief` its ground. */
export function createCamera(
  map: MapLibreMap,
  frame: () => [number, number, number, number] | null,
  relief: Pick<Relief, 'get' | 'set'>,
): MapCamera {
  /** Whether a place lies before the camera, reckoned on level ground. */
  const isAhead = (lonDeg: number, latDeg: number): boolean => {
    const pitch = map.getPitch();
    if (pitch === 0) return true;
    const center = map.getCenter();
    const pxPerDeg = (WORLD_PX * 2 ** map.getZoom()) / 360;
    const east = (lonDeg - center.lng) * pxPerDeg;
    const north = ((latDeg - center.lat) * pxPerDeg) / Math.cos((center.lat * Math.PI) / 180);
    const turn = (map.getBearing() * Math.PI) / 180;
    const away =
      (east * Math.sin(turn) + north * Math.cos(turn)) * Math.sin((pitch * Math.PI) / 180);
    return away > (NEAR - 1) * CAMERA_HEIGHTS * map.getCanvas().clientHeight;
  };
  const pixelOf = (lonDeg: number, latDeg: number): readonly [number, number] | null => {
    if (!isAhead(lonDeg, latDeg)) return null;
    const { x, y } = map.project([lonDeg, latDeg]);
    return [x, y];
  };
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
      if (box === null) return;
      const pitch = map.getTerrain() === null ? 0 : map.getPitch();
      map.fitBounds(box, { bearing: 0, pitch, linear: true });
    },
    fitBox({ west, south, east, north }) {
      map.fitBounds([west, south, east, north], {
        bearing: map.getBearing(),
        pitch: map.getPitch(),
        padding: FIT_PADDING_PX,
        maxZoom: Math.max(FIT_ZOOM, map.getZoom()),
        linear: true,
      });
    },
    pose() {
      const { lng, lat } = map.getCenter().wrap();
      const times = relief.get();
      return {
        center: { latDeg: lat, lonDeg: lng },
        zoom: map.getZoom(),
        bearingDeg: map.getBearing(),
        pitchDeg: map.getPitch(),
        relief: times,
        centerHeightM: times === null ? null : map.getCenterElevation() / times,
      };
    },
    jumpTo(pose, isUnderWay = false) {
      const { center, zoom, bearingDeg, pitchDeg, relief: times } = pose;
      // First, since the raised map tilts further.
      relief.set(times);
      const to = {
        center: [center.lonDeg, center.latDeg] as [number, number],
        zoom,
        bearing: bearingDeg,
        pitch: pitchDeg,
        ...holdHeight(map, pose, relief.get()),
      };
      // MapLibre copies the data onto the events of the movement.
      map.jumpTo(to, isUnderWay ? { isUnderWay: true } : undefined);
    },
    view: () => viewOf(map),
    project(lonDeg, latDeg, out) {
      const [x, y] = pixelOf(lonDeg, latDeg) ?? [BEHIND_PX, BEHIND_PX];
      out[0] = x;
      out[1] = y;
    },
    projectPath(places) {
      const corners = places.map(({ lonDeg, latDeg }) => pixelOf(lonDeg, latDeg));
      if (map.getTerrain() === null) return corners;
      return corners.flatMap((to, i) => {
        const [a, b, from] = [places[i - 1], places[i], corners[i - 1]];
        if (a === undefined || b === undefined) return [to];
        // A piece that runs behind the camera has no length on the screen, so it gets every step.
        const px =
          from == null || to === null ? Infinity : Math.hypot(to[0] - from[0], to[1] - from[1]);
        const steps = Math.min(MOST_STEPS, Math.max(1, Math.ceil(px / STEP_PX)));
        return Array.from({ length: steps }, (_, k) => {
          const part = (k + 1) / steps;
          return pixelOf(
            a.lonDeg + (b.lonDeg - a.lonDeg) * part,
            a.latDeg + (b.latDeg - a.latDeg) * part,
          );
        });
      });
    },
    unproject(xPx, yPx, out) {
      const { lng, lat } = map.unproject([xPx, yPx]).wrap();
      out[0] = lng;
      out[1] = lat;
    },
  };
}
