/**
 * The messages of the tile worker (M16 plan T04).
 *
 * @remarks
 * Owns: `TileJoinRequest`, `JoinedTile` and `TileJoinReply`.
 * Does not own: the envelope (`protocol.ts`) or how tiles are joined (`@miltiadis/domain/tiles`).
 * Runs in: types only; the window and the worker import them.
 */
import type { VectorPart } from '@miltiadis/domain/tiles';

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

/** The tile, or that one of its parts cannot be read. */
export type TileJoinReply =
  { readonly ok: true; readonly tile: JoinedTile } | { readonly ok: false };
