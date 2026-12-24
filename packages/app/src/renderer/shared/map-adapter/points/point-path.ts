/**
 * The one face of the two point paths for R-1000 (M1 plan 4.12, 7.2; STD-PAT-03), so that the choice
 * between them at M3 changes no caller (PA-7).
 *
 * @remarks
 * Owns: what a caller does with a path, and what the map does to keep it through a new style or a
 * lost context.
 * Does not own: drawing (`geojson-path.ts`, `instanced-layer.ts`) or the buffer's layout
 * (`instance-buffer.ts`).
 * Runs in: Electron renderer. No DOM.
 */
import type { WorldPoint } from './mercator-grid.ts';

/** The state of all points after one tick. */
export interface PointTick {
  /** `count` instances of the layout of `instance-buffer.ts`; read during `publish` and not kept. */
  readonly buffer: ArrayBuffer;
  readonly count: number;
  readonly tickId: number;
}

export interface PointPathOptions {
  /** The place that the positions of every tick are offsets from. */
  readonly origin: WorldPoint;
  /** The most instances a tick holds. */
  readonly capacity: number;
}

export interface PointPathCounters {
  /** Draw calls of the instanced layer; the GeoJSON path makes none of its own. */
  readonly draws: number;
  /** Ticks handed to the map: buffer uploads, or diffs of the source. */
  readonly uploads: number;
  /** Bytes of the buffer uploads. */
  readonly uploadBytes: number;
  /** Ticks that a newer one replaced before the map took them. */
  readonly droppedTicks: number;
}

export interface PointPath {
  /** Shows `tick`; resolves once the map has taken it, or a newer tick that replaced it. */
  publish(tick: PointTick): Promise<void>;
  /** 0 to 1 between the two places of the published tick. The GeoJSON path ignores it. */
  setAlpha(alpha: number): void;
  counters(): PointPathCounters;
  /** Takes the points off the map and frees what the path holds. */
  remove(): void;
}

/** A path as the map adapter holds it. */
export interface AttachedPointPath extends PointPath {
  /** Puts what the path needs on a loaded style that lacks it: `setStyle` drops it. */
  attach(): void;
  /** The WebGL context is gone, with every object in it. */
  lost(): void;
}
