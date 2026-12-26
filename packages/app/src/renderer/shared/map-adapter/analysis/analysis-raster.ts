/**
 * What the analysis layer draws: rasters of the terrain service and how their classes look (M2 plan 7.5).
 *
 * @remarks
 * Owns: the port that the features draw through, and the numbers of the classes of a view.
 * Does not own: WebGL (`analysis-layer.ts`) or what is worked out (`@miltiadis/terrain`).
 * Runs in: Electron renderer.
 */
import type { PackFrame } from '@miltiadis/domain';
import type { InColors } from '../style/look.ts';

/** The classes of a viewshed as they are drawn: indices of a look. */
export const VIEW_CLASS = {
  seen: 0,
  marginal: 1,
  hidden: 2,
  unknown: 3,
  probablyHidden: 4,
} as const;

/** How a class is filled, so that no class is told by its colour alone. */
export type ClassPattern = 'solid' | 'stripes' | 'broken-stripes' | 'dots';

/** UNITS: red, green, blue and alpha, each 0 to 1; alpha 0 leaves the class out. */
export interface ClassLook {
  readonly color: readonly [number, number, number, number];
  readonly pattern: ClassPattern;
}

/** How the rasters of one kind look, and for a view the target and the margins that make the classes. */
export interface AnalysisStyle {
  /** By class, at most 16. */
  readonly looks: InColors<readonly ClassLook[]>;
  readonly targetMm?: number;
  /** By source rank, 16 of them; as the service says when it opens a pack. */
  readonly marginsMm?: readonly number[];
  /** The classes are not steps of one scale: a smooth edge takes the class with the most weight, never a mean. */
  readonly isUnordered?: boolean;
  /** The kind whose strength it follows; its own when left out. */
  readonly strengthOf?: RasterKind;
}

/** `view`: four bytes a cell, a texel of a viewshed. `classes`: one byte a cell, 255 for none. */
export type RasterKind = 'view' | 'classes';

/** UNITS: cells and millimetres of the grid that `frame` describes; row 0 is the southern one. */
export interface AnalysisRaster {
  /** A raster of the same id takes the place of the one before, once it is on the graphics card. */
  readonly id: string;
  /** Rasters of a higher order lie over those of a lower one. */
  readonly order: number;
  readonly kind: RasterKind;
  readonly frame: PackFrame;
  readonly cellMm: number;
  readonly originCol: number;
  readonly originRow: number;
  readonly cols: number;
  readonly rows: number;
  /** Cells on each side that are in `data` for smooth edges and are not drawn; 0 when left out. */
  readonly margin?: number;
  /** The cells. It may lie in shared memory, and stays as it is until `release`. */
  readonly data: Uint8Array;
  /**
   * Of a view, the same cells over the bare ground, where the heights of what stands on it are estimates:
   * what only that hides then has a class of its own. It lives as long as `data`.
   */
  readonly overGround?: Uint8Array;
  /** Left out: what a finer raster draws round `xMm`, `yMm`. */
  readonly hole?: { readonly xMm: number; readonly yMm: number; readonly radiusMm: number };
  /** The place that it is seen from, from which it spreads out in a video. */
  readonly eye?: { readonly xMm: number; readonly yMm: number };
  /** Its own look, in place of the one of its kind. */
  readonly style?: AnalysisStyle;
  /** Called once, when the map needs `data` no more: it was replaced or removed. */
  readonly release?: () => void;
}

/** How much of a raster is there. */
export interface RasterShown {
  /** 0 to 1. */
  readonly opacity: number;
  /** UNITS: mm. How far it has spread from its eye; null for all of it. */
  readonly reachMm: number | null;
  /** Of a view: another height of the target than that of its style. */
  readonly targetMm?: number;
}
export type ShareOf = (rasterId: string) => RasterShown;

/** The analysis rasters of the map. They lie on the ground: under contours, roads and names. */
export interface AnalysisLayer {
  upsert(raster: AnalysisRaster): void;
  remove(id: string): void;
  /** Whether the edges between classes are drawn smooth; else every cell is a square. */
  setSmooth(isSmooth: boolean): void;
  /** Changes the look of every raster of a kind without reading its cells again. */
  setStyle(kind: RasterKind, style: AnalysisStyle): void;
  /** Multiplies the opacity of every raster of a kind, up to opaque; 1 leaves the looks as they are. */
  setStrength(kind: RasterKind, share: number): void;
  /** Says how much of each raster is there, by its id, as a video needs; null for all of each. */
  setShares(shareOf: ShareOf | null): void;
}
