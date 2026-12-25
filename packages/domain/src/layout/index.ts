/**
 * The layout of the shared memory that the kernels work in (sub-path `@miltiadis/domain/layout`).
 *
 * @remarks
 * Owns: the list of what is exported: the generated constants, and for the generator the descriptor.
 * Does not own: creating or viewing the memory (`@miltiadis/terrain`).
 * Runs in: every runtime.
 *
 * @see docs/formats/memory-layout-v2.md
 */
export {
  BLOCK_ENTRY,
  COUNTERS,
  EXPOSURE_PARAMS,
  EXPOSURE_VIEW,
  FIXED_BYTES,
  LOS_OUT,
  LOS_PAIR,
  LOS_PARAMS,
  HEADER,
  HEAP_EXTENT,
  JOB_SLOT,
  LAYOUT_HASH,
  LAYOUT_MAGIC,
  LAYOUT_VERSION,
  PARTS,
  PYRAMID_PARAMS,
  PYRAMID_RESULT,
  REGIONS,
  SIZES,
  TILE_CODEC_PARAMS,
  UPSAMPLE_PARAMS,
  VIEWSHED_PARAMS,
  CLASSIFY_PARAMS,
  CLASSIFY_RESULT,
  SAMPLE_OUT,
  SAMPLE_PARAMS,
  SLOPE_PARAMS,
  SLOPE_RESULT,
  WORKER_CONTEXT,
} from './terrain-regions.generated.ts';
export type { LayoutSpec, PartSpec, RecordSpec, RegionSpec } from './define-layout.ts';
export { fieldOffsets, layoutFaults, regionOffsets } from './define-layout.ts';
export { TERRAIN_LAYOUT } from './terrain-regions.layout.ts';
