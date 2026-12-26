/**
 * The messages of the tile worker (M16 plan T04).
 *
 * @remarks
 * Owns: what the worker is asked, a tile of several packs, the ground of the map in 3D or the bodies of buildings,
 * and its answers.
 * Does not own: the envelope (`protocol.ts`) or how tiles are joined (`@miltiadis/domain/tiles`) or
 * what stands on the ground (`standing/`).
 * Runs in: types only; the window and the worker import them.
 */
import type { VectorPart } from '@miltiadis/domain/tiles';
import type { AreaTile } from './standing/areas.ts';
import type { RoofMesh } from './standing/roofs.ts';

/** What the pixels of a tile are, or that it has features instead. */
export type TileKind = 'features' | 'heights' | 'photo';

/** One tile to put together. Where two parts share ground, the later one counts. */
export interface TileJoinRequest {
  readonly kind: TileKind;
  /** The bytes as the archives gave them: a vector tile, or a picture. */
  readonly parts: readonly VectorPart[];
}

/** A tile that was put together: features as bytes, pixels as a picture; `null` for nothing in it. */
export type JoinedTile = ArrayBuffer | ImageBitmap | null;

/** A picture of heights, as an archive gave it or put together. */
export type HeightPicture = ArrayBuffer | ImageBitmap;

/** Woods for a tile of the ground of the map in 3D, and no building that is drawn as a body. */
export interface GroundRequest {
  readonly kind: 'ground';
  readonly heights: HeightPicture;
  /** The same tile without trees and buildings; null when no building of `outlines` is in `heights`. */
  readonly bare: HeightPicture | null;
  /** Tiles of the base map, whose layer `building` has the outlines. */
  readonly outlines: readonly AreaTile[];
  /** Tiles with the layers `woods` and `buildings` of estimated height. */
  readonly objects: readonly AreaTile[];
  /** UNITS: m of the ground on a side of the tile. */
  readonly sideM: number;
}

/** The bodies of the measured buildings of a tile. */
export interface RoofRequest {
  readonly kind: 'roofs';
  readonly surface: HeightPicture;
  readonly bare: HeightPicture;
  readonly outlines: readonly AreaTile[];
  /** The heights may be a coarser tile: the tile that is made lies in it at `(p + from) / times`. */
  readonly times: number;
  readonly from: readonly [x: number, y: number];
  /** UNITS: m of the ground on a side of the tile that is made. */
  readonly sideM: number;
}

/** Whatever the worker is asked. */
export type TileRequest = TileJoinRequest | GroundRequest | RoofRequest;

/** The tile, or that one of its parts cannot be read. */
export type TileJoinReply =
  { readonly ok: true; readonly tile: JoinedTile | RoofMesh } | { readonly ok: false };
