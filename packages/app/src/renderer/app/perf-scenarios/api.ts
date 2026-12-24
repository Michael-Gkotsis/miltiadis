/**
 * What a bench run may ask of the performance scenarios: plain numbers in and out, so that the
 * Playwright specs can read this contract (M1 plan 5.5).
 *
 * @remarks
 * Owns: `PerfScenarios` and its place on `window`.
 * Does not own: the scenarios (`index.ts` and the files beside it).
 * Runs in: Electron renderer; the types in Node too. It imports nothing.
 */

/** What the scripted camera path measured. */
export interface PathFigures {
  /** The frame intervals of the map while the path ran. */
  readonly intervalsMs: readonly number[];
  /** Animation frames that came more than 100 ms after the one before: no frame time holds them. */
  readonly stallCount: number;
}

export interface PerfScenarios {
  /** The frames the map has drawn since it was made. */
  readonly frameCount: () => number;
  /** Waits until no frame was drawn for `quietMs`; false when that did not come within `limitMs`. */
  readonly untilQuiet: (quietMs: number, limitMs: number) => Promise<boolean>;
  /** Plays `M1-pan-zoom` round `latDeg`, `lonDeg`, 30 s of wall time. */
  readonly playPanZoom: (latDeg: number, lonDeg: number) => Promise<PathFigures>;
  /** Takes the next release of a pointer as the press that opens a terrain pack. */
  readonly watchPackOpen: () => void;
  /** From that press to the first complete frame of the pack. */
  readonly packOpenMs: () => Promise<number>;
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
