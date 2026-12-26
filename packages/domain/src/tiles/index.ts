/**
 * Sub-path `@miltiadis/domain/tiles`: putting one map tile together from those of several terrain packs
 * (M16 plan T04).
 *
 * @remarks
 * Owns: the public surface of the sub-path: ground in convex pieces, which
 * pack gives which ground of a tile, vector tiles and pixel tiles of several
 * packs written as one.
 * Does not own: the order of the packs, reading archives, or decoding pictures (the callers: the map of
 * `app`, the pack builder).
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * UNITS: ground is given in the square of a tile, 0 to 1 eastward and southward; it may reach over the edges.
 *
 * @packageDocumentation
 */

export { boxOf, boxShape, cut, meets, outsideOf } from './convex.ts';
export type { Convex, SquareBox, SquarePoint } from './convex.ts';
export { boxGround, frameGround, sharesOf, type Ground } from './ground.ts';
export type { TileShare } from './ground.ts';
export { eachField, WireReader } from './wire.ts';
export { joinVectorTiles, TILE_MARGIN } from './join-vector.ts';
export type { VectorPart } from './join-vector.ts';
export { readAreas, type TileArea } from './read-areas.ts';
export { enlargeHeights, fillHeights, layPixels } from './join-pixels.ts';
export type { TilePlace } from './join-pixels.ts';
