/**
 * What a bench run may ask of the performance scenarios: plain numbers in and out, so that the
 * Playwright specs can read this contract (M1 plan 5.5).
 *
 * @remarks
 * Owns: `PerfScenarios` and its place on `window`.
 * Does not own: the scenarios (`index.ts` and the files beside it).
 * Runs in: Electron renderer; the types in Node too. It imports types only.
 */
import type { PackManifest } from '@miltiadis/domain';

/** What the scripted camera path measured. */
export interface PathFigures {
  /** Every interval between two frames of the map while the path ran, however long. */
  readonly intervalsMs: readonly number[];
}

/** The open pack, as R-1000 places its points on it. */
export interface R1000Request {
  /** `frame` of the pack's manifest. */
  readonly frame: PackManifest['frame'];
  /** The middle of the pack, which the camera looks at. */
  readonly anchor: { readonly latDeg: number; readonly lonDeg: number };
}

/** One run of R-1000. */
export interface R1000Run extends R1000Request {
  readonly path: 'geojson' | 'instanced';
  readonly ticksPerSecond: 1 | 10 | 60;
  /** `scripted` plays `M1-pan-zoom`, 30 s; `static` stands for `durationMs`. */
  readonly camera: 'static' | 'scripted';
  readonly durationMs: number;
}

/** What one run of R-1000 measured. */
export interface R1000Figures {
  /** Every interval between two frames of the run, however long. */
  readonly intervalsMs: readonly number[];
  /** For each publish, the time until the map had taken its tick. */
  readonly turnaroundMs: readonly number[];
  /**
   * Ticks handed to the path during the run. A timer that a slow frame held back publishes once for
   * the ticks it missed, so a machine that keeps up publishes the tick rate and a slow one fewer.
   */
  readonly publishes: number;
  /** Those that a newer one replaced before the map took them. */
  readonly droppedTicks: number;
}

/** Exact counts of the instanced path over a number of ticks. */
export interface R1000Counters {
  readonly draws: number;
  readonly frames: number;
  readonly uploadBytes: number;
  readonly ticks: number;
}

export interface PerfScenarios {
  /** The frames the map has drawn since it was made. */
  readonly frameCount: () => number;
  /** Waits until no frame was drawn for `quietMs`; false when that did not come within `limitMs`. */
  readonly untilQuiet: (quietMs: number, limitMs: number) => Promise<boolean>;
  /** Plays `M1-pan-zoom` round `latDeg`, `lonDeg`, 30 s of wall time. */
  readonly playPanZoom: (latDeg: number, lonDeg: number) => Promise<PathFigures>;
  /** Starts a movement that a bench drives itself: until `releaseMotion`, no gap is a pause. */
  readonly holdMotion: () => void;
  readonly releaseMotion: () => void;
  /** Runs R-1000 once on the open pack. */
  readonly playR1000: (run: R1000Run) => Promise<R1000Figures>;
  /** Takes the draws and uploads of the instanced point path over 60 ticks. */
  readonly countPathB: (request: R1000Request) => Promise<R1000Counters>;
  /** Waits for the next opening of a terrain pack. */
  readonly watchPackOpen: () => void;
  /** From the request of that pack to its first complete frame, as the application measured it. */
  readonly packOpenMs: () => Promise<number>;
  /** Has every terrain worker work out viewsheds, one after the other, until `restTerrain`. */
  readonly keepTerrainBusy: (frame: PackManifest['frame']) => void;
  /** Ends that; answers how many viewsheds were finished. */
  readonly restTerrain: () => Promise<number>;
  /** Times every movement of the pointer until the chart in `region` is drawn after it. */
  readonly startChartLatency: (region: string) => void;
  readonly stopChartLatency: () => readonly number[];
  /** Times every movement of a held pointer until `stopDragLatency`. */
  readonly startDragLatency: () => void;
  /** For each of those movements, the time until the frame that follows it was drawn. */
  readonly stopDragLatency: () => readonly number[];
}

declare global {
  interface Window {
    /** Set once a bench run has loaded the chunk; never by the application. */
    perfScenarios?: PerfScenarios;
  }
}
