/**
 * The only door to MapLibre: the map adapter (M0 plan 7.8; STD-FSD-07, STD-PAT-06).
 *
 * @remarks
 * Owns: every import of `maplibre-gl`, its stylesheet and its worker file; the one canvas and its
 * input handlers (drag pans, wheel and pinch zoom, arrow keys pan, `+` and `-` zoom; north stays up).
 * Does not own: how many maps exist or when one is made (`app/map-host`). Callers load this module
 * with a dynamic import, so MapLibre is a chunk of its own (M0 plan 5.1).
 * Runs in: Electron renderer. MapLibre draws with one worker of its own, loaded from this origin.
 *
 * SECURITY: the style holds no URL (no glyphs, sprites, tiles or text plugin), so MapLibre asks for
 * nothing. The worker is a file of the application, which `worker-src 'self'` allows.
 */
import { Map as MapLibreMap, setWorkerCount, setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import bundledWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import styles from './map-adapter.module.css';

/** A style with a background and nothing on it. */
export interface EmptyStyle {
  /** A CSS colour from the tokens. */
  readonly backgroundColor: string;
}

/** What the application does with the map. M1 adds sources and layers. */
export interface MapAdapter {
  /** Moves the one canvas into `container`; never creates a second map. */
  mount(container: HTMLElement): void;
  /** Calls `listener` once, at the first complete frame, at once if it is past; returns the stop. */
  onFirstFrame(listener: () => void): () => void;
  /** Calls `listener` with the time between two frames of one movement; feeds the frame ring. */
  onFrame(listener: (intervalMs: number) => void): () => void;
  /** Calls `listener` each time a movement of the view ends, by input or by call; returns the stop. */
  onMoveEnd(listener: () => void): () => void;
  /** The accessible name of the canvas, in the language of the interface. */
  setLabel(label: string): void;
  /** Moves the view by pixels, eased over the library's time, or over `durationMs`: 0 jumps. */
  panBy(dxPx: number, dyPx: number, durationMs?: number): void;
  /** The centre in degrees times ten million, longitude within -180 to 180. */
  getCenterE7(): { lonE7: number; latE7: number };
  /** The zoom level times one thousand. */
  getZoomMilli(): number;
  destroy(): void;
}

/** The start view. An empty map has no place of its own; at this zoom it pans freely both ways. */
const START_ZOOM = 10;

/** The URL of MapLibre's worker as the build wrote it. */
export function mapWorkerUrl(): URL {
  return new URL(bundledWorkerUrl, location.href);
}

/** Creates the map in an element of its own, which `mount` then places. */
export function createMapAdapter(opts: { workerUrl: URL; style: EmptyStyle }): MapAdapter {
  setWorkerUrl(opts.workerUrl.href);
  setWorkerCount(1); // M0 plan 2.4
  const host = document.createElement('div');
  host.className = styles['host'] ?? '';
  const map = new MapLibreMap({
    container: host,
    style: {
      version: 8,
      sources: {},
      layers: [
        {
          id: 'background',
          type: 'background',
          paint: { 'background-color': opts.style.backgroundColor },
        },
      ],
    },
    center: [0, 0],
    zoom: START_ZOOM,
    attributionControl: false, // nothing on the map has a source to credit
    dragRotate: false,
    pitchWithRotate: false,
    touchPitch: false,
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();

  let hasLoaded = false;
  let lastFrameMs: number | null = null;
  const firstFrameListeners = new Set<() => void>();
  const frameListeners = new Set<(intervalMs: number) => void>();
  const moveEndListeners = new Set<() => void>();
  map.on('moveend', () => {
    for (const listener of moveEndListeners) listener();
  });
  void map.once('load', () => {
    hasLoaded = true;
    for (const listener of firstFrameListeners) listener();
    firstFrameListeners.clear();
  });
  map.on('render', () => {
    const nowMs = performance.now();
    if (lastFrameMs !== null) {
      for (const listener of frameListeners) listener(nowMs - lastFrameMs);
    }
    lastFrameMs = nowMs;
  });
  // The map draws only when something changes: the pause before the next frame is not a frame time.
  map.on('idle', () => {
    lastFrameMs = null;
  });

  return {
    mount(container) {
      if (host.parentElement === container) return;
      container.append(host);
      map.resize();
    },
    onFirstFrame(listener) {
      if (hasLoaded) listener();
      else firstFrameListeners.add(listener);
      return () => firstFrameListeners.delete(listener);
    },
    onFrame(listener) {
      frameListeners.add(listener);
      return () => frameListeners.delete(listener);
    },
    onMoveEnd(listener) {
      moveEndListeners.add(listener);
      return () => moveEndListeners.delete(listener);
    },
    setLabel(label) {
      map.getCanvas().setAttribute('aria-label', label);
    },
    panBy(dxPx, dyPx, durationMs) {
      map.panBy([dxPx, dyPx], durationMs === undefined ? {} : { duration: durationMs });
    },
    getCenterE7() {
      const center = map.getCenter().wrap();
      return { lonE7: Math.round(center.lng * 1e7), latE7: Math.round(center.lat * 1e7) };
    },
    getZoomMilli() {
      return Math.round(map.getZoom() * 1000);
    },
    destroy() {
      firstFrameListeners.clear();
      frameListeners.clear();
      moveEndListeners.clear();
      map.remove();
      host.remove();
    },
  };
}
