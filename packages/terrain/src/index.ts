/**
 * Terrain engine entry point.
 *
 * @remarks
 * Owns: the grid files: their format, reader, writer, rounding of heights and content hash (`src/gridstore/`). Terrain
 * analysis arrives here with the later tasks of M2.
 * Does not own: the kernel module loader, the shared memory and the TypeScript twins of the kernels,
 * which are the sub-path `@miltiadis/terrain/kernels` (`src/kernels/index.ts`); the Rust kernels
 * (`crates/`); anything that formats for people.
 * Runs in: Web Worker, Node, utility process. No DOM.
 *
 * INVARIANT: imports `domain` only.
 *
 * @see docs/formats/grid-store-v1.md
 * @see docs/plans/M00-foundations.md section 2.2
 *
 * @packageDocumentation
 */

export type { HashedTile } from './gridstore/content-hash.ts';
export { GridContentHash } from './gridstore/content-hash.ts';
export type { GridHeader, GridIndex } from './gridstore/format.ts';
export {
  GRID_ENTRY_BYTES,
  GRID_HEADER_BYTES,
  GRID_VERSION,
  LAYER_KINDS,
  PAYLOAD_EXCESS_BYTES,
  PLANE,
  TILE_FLAG,
  tileBytesOf,
  tileKey,
  tileOfKey,
} from './gridstore/format.ts';
export {
  ABOVE_GROUND_MAX,
  aboveGroundOf,
  HEIGHT_MAX_CM,
  HEIGHT_MIN_CM,
  heightCmOf,
  heightTile,
  NO_ABOVE_GROUND,
  NO_HEIGHT_CM,
} from './gridstore/quantise.ts';
export { parseGridHeader, parseGridIndex } from './gridstore/reader.ts';
export type {
  CellFacts,
  GridFileSpec,
  GridTile,
  GridWriter,
  PackedCells,
} from './gridstore/writer.ts';
export { cellFacts, createGridWriter } from './gridstore/writer.ts';
