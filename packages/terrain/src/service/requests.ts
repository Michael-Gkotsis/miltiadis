/**
 * What the terrain service is asked and what it answers (M2 plan 7.1).
 *
 * @remarks
 * Owns: the shapes of requests and answers, in whole millimetres and codes.
 * Does not own: answering (`terrain-service.ts`); words and units for people (`app`).
 * Runs in: every runtime.
 *
 * UNITS: `xMm` and `yMm` are millimetres east and north of the south-west corner of the pack's grid; heights
 * of eyes and targets are millimetres above the ground.
 */
import type { GridBearing, Result } from '@miltiadis/domain';
import type { JOB_CLASS } from '../jobs/job-board.ts';
import type { TerrainError } from '../ports/byte-source.ts';

/** A place on the grid. */
export interface GridPoint {
  readonly xMm: number;
  readonly yMm: number;
}

/** What blocks a line: the bare ground, all that stands on it, or all but woods. */
export type BlockMode = 'bare' | 'surface' | 'structures';

/** How a request is run. */
export interface RequestOptions {
  readonly class?: keyof typeof JOB_CLASS;
  /** 1 to 31: a newer request of the same stream replaces this one, whose answer is then `terrain.cancelled`. */
  readonly stream?: number;
}

/** How heights at places are read. */
export interface SampleOptions extends RequestOptions {
  /** Whether trees count among what stands there; not when left out. */
  readonly hasWoods?: boolean;
}

/**
 * Whether one end sees the other: for certain, by no more than the margin, or not known. In a pack with
 * estimated objects `hidden` is what the ground hides, and `probably-hidden` what only an object does.
 */
export type SightClass =
  'visible' | 'marginal-visible' | 'marginal-hidden' | 'probably-hidden' | 'hidden' | 'unknown';

/** A sight line between two places. */
export interface LosRequest {
  readonly a: GridPoint;
  readonly b: GridPoint;
  readonly observerHeightMm: number;
  readonly targetHeightMm: number;
  readonly blockMode: BlockMode;
  readonly isCurved: boolean;
  /** Whether B, with the height of an observer, also looks at a target at A. */
  readonly isBothWays?: boolean;
  /** Whether the answer holds the profile that the calculation read, for a chart. */
  readonly hasProfile?: boolean;
}

/** What one end sees. */
export interface SightAnswer {
  readonly class: SightClass;
  /** Smallest gap between line and terrain; below 0 when something stands in the line. */
  readonly minClearMm: number;
  /** Height above the ground from which a target at the far end is seen. */
  readonly requiredMm: number;
  /** Distance from the eye to the place of the smallest gap. */
  readonly critDistMm: number;
  /** Distance from the eye to the first thing in the line; null when nothing is. */
  readonly firstBlockDistMm: number | null;
  /** The gap within which the class is uncertain; null when a source does not state its error. */
  readonly marginMm: number | null;
  /**
   * The same over the bare ground, in a pack whose objects have estimated heights; `class` holds both. Null
   * without estimates, and when only the ground was asked for.
   */
  readonly overGround: Omit<SightAnswer, 'overGround'> | null;
}

/**
 * Heights along a sight line at equal steps, both ends included, in millimetres above the same level as those
 * of a `ProfileResult`.
 */
export interface SightProfile {
  /** Top of what can block. */
  readonly blockMm: Int32Array;
  /** Height of the bare ground, in a pack whose objects have estimated heights; null as `overGround` is. */
  readonly groundMm: Int32Array | null;
  /** Height of the line. Where the curve of the earth counts it hangs between its ends: the earth rises to it. */
  readonly lineMm: Int32Array;
}

/** The answer to a `LosRequest`. */
export interface LosResult {
  /** Level of the grid, and the side of its cells. */
  readonly level: number;
  readonly cellMm: number;
  /** The centres of the cells between which the line runs. */
  readonly from: GridPoint;
  readonly to: GridPoint;
  readonly lengthMm: number;
  /** How much lower the far end looks than on a flat earth; 0 when its curve does not count. */
  readonly dropMm: number;
  readonly fromA: SightAnswer;
  readonly fromB: SightAnswer | null;
  readonly profile: SightProfile | null;
}

/** From one place to many, such as the stations of a line that somebody drew. */
export interface SightsRequest extends Pick<
  LosRequest,
  'observerHeightMm' | 'targetHeightMm' | 'blockMode' | 'isCurved'
> {
  readonly observer: GridPoint;
  /** At most 16,384. */
  readonly targets: readonly GridPoint[];
}

/** The answer to a `SightsRequest`: a class for each target. */
export interface SightsResult {
  /** Level of the grid, and the side of its cells: one for all targets. */
  readonly level: number;
  readonly cellMm: number;
  /** A target in the cell of the observer or in one beside it is seen: nothing lies between. */
  readonly classes: readonly SightClass[];
}

/** Heights along a line. */
export interface ProfileRequest {
  readonly a: GridPoint;
  readonly b: GridPoint;
}

/** Heights at places, one entry for each. */
export interface HeightSamples {
  readonly level: number;
  readonly cellMm: number;
  /** Height of the ground; null where it is not known. */
  readonly groundMm: readonly (number | null)[];
  /** Height of what stands there above the ground, trees only as `hasWoods` says; null where it is not known. */
  readonly objectMm: readonly (number | null)[];
}

/** The answer to a `ProfileRequest`: stations at equal distances, both ends included. */
export interface ProfileResult extends HeightSamples {
  readonly lengthMm: number;
}

/** What can be seen from a place. */
export interface ViewshedRequest {
  readonly observer: GridPoint;
  readonly observerHeightMm: number;
  readonly radiusMm: number;
  readonly blockMode: BlockMode;
  readonly isCurved: boolean;
  /** Height of the target for the counts; the map can show others without a new request. */
  readonly targetHeightMm: number;
  /** The sector to look at, clockwise from left to right; all round without it. */
  readonly limits?: { readonly left: GridBearing; readonly right: GridBearing };
  /** By rays, or by a sight line to every cell, which takes far longer. */
  readonly method?: 'rays' | 'exact';
  /** Only the quick coarse answer, as during a drag. */
  readonly isPreviewOnly?: boolean;
}

/** Cells of each class. */
export interface ClassCounts {
  readonly seen: number;
  readonly marginal: number;
  /** Hidden by an estimated object alone; 0 in a pack without estimates. */
  readonly probablyHidden: number;
  readonly hidden: number;
  readonly unknown: number;
}

/** A finished part of a viewshed: the cells of one distance band. */
export interface ViewshedLayer {
  readonly key: string;
  /** Whether it is the quick answer, which finer layers replace. */
  readonly isPreview: boolean;
  /** 0 for the nearest band, whose cells count where two bands overlap. */
  readonly band: number;
  readonly level: number;
  readonly cellMm: number;
  /** The south-west cell, in cells of the level. */
  readonly originCol: number;
  readonly originRow: number;
  readonly cols: number;
  readonly rows: number;
  /** Byte offset in the shared memory of one word for each cell, row by row from the south-west. */
  readonly offset: number;
  /** The same cells over the bare ground, in a pack whose objects have estimated heights; else null. */
  readonly overGroundOffset: number | null;
  readonly counts: ClassCounts;
  /** Whether it was kept from an earlier request. */
  readonly isCached: boolean;
  /** Ends the hold on the bytes. Call it once, when they are drawn or copied. */
  readonly release: () => void;
}

/** A request that is being answered part by part. */
export interface ViewshedRun {
  /** Resolves after the last layer; an error says why there is no more. */
  readonly done: Promise<Result<void, TerrainError>>;
  /** Done and all parts of the layer that is being made. */
  progress(): { readonly done: number; readonly count: number } | undefined;
  cancel(): void;
}

/** One of the places from which an area is looked at. */
export type ExposureView = Pick<
  ViewshedRequest,
  'observer' | 'observerHeightMm' | 'radiusMm' | 'limits'
>;

/** From how many of up to 64 places each cell of an area is seen. */
export interface ExposureRequest extends Pick<
  ViewshedRequest,
  'blockMode' | 'isCurved' | 'targetHeightMm'
> {
  readonly views: readonly ExposureView[];
  /**
   * The classes to tell apart: class i begins at `steps[i]` places that see a cell for certain. Ascending
   * from 1, at most 12.
   */
  readonly steps: readonly number[];
}

/** The answer to an `ExposureRequest`. */
export interface ExposureLayer extends Pick<
  ViewshedLayer,
  'level' | 'cellMm' | 'originCol' | 'originRow' | 'cols' | 'rows' | 'release'
> {
  /**
   * Byte offset in the shared memory of one byte for each cell, row by row from the south-west: its class,
   * or 255 where no viewshed reaches. The classes are those of `steps`, then: seen by none for certain but
   * perhaps by one; hidden from all; not known; hidden from all by estimated objects alone.
   */
  readonly offset: number;
  /** Cells of each class. */
  readonly counts: readonly number[];
  /** What each place sees by itself, in the order of the request. */
  readonly byView: readonly ClassCounts[];
}

/** A tile of slope classes or of land cover, by its place in a level. */
export interface SlopeTileRef {
  readonly level: number;
  readonly col: number;
  readonly row: number;
}
