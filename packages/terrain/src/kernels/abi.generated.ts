// GENERATED: by `pnpm kernels:build` (packages/tools/src/kernels/gen-abi.ts) from crates/kernels-wasm/abi.json. Edit the JSON, not this file.

/** ABI version of the export list; `abi_version()` of the module returns it. */
export const ABI_VERSION = 3;

/** Pages of the shared memory the module may import at most (64 KiB each). */
export const MEMORY_MAX_PAGES = 65536;

/** Status codes of the exports; a status other than 0 is also in the context block's `lastError`. */
export const STATUS = {
  ok: 0,
  range: 1,
  misaligned: 2,
  countAboveLimit: 3,
  badParams: 4,
  corrupt: 5,
} as const;

/** The largest count each export accepts; a larger one returns `STATUS.countAboveLimit`. */
export const LIMITS = {
  sk_sha256_compress: 1023,
  tk_checksum_u16: 1048576,
  tk_stack_probe: 24,
  tk_crc32: 4194304,
} as const;

/** Every export of the module, in `abi.json` order; the build fails on any other. */
export const EXPORT_NAMES = [
  'abi_version',
  'layout_hash',
  'sk_sha256_compress',
  'tk_checksum_u16',
  'tk_stack_probe',
  'tk_tile_decode',
  'tk_tile_filter',
  'tk_crc32',
  'tk_pyramid_reduce',
  'tk_tile_upsample',
  'tk_los_batch',
  'tk_los_profile',
  'tk_window_build',
  'tk_viewshed_r2_sector',
  'tk_viewshed_r3_rows',
  'tk_classify_clearance',
  'tk_slope_band_tile',
  'tk_profile',
  'tk_sample_points',
  'tk_exposure_accumulate',
  '__stack_pointer',
  '__heap_base',
] as const;

/** The module's exports. All arguments are byte offsets or counts, and every result is a `u32`. */
export interface KernelExports {
  /** The ABI version of the export list (3). */
  abi_version(): number;
  /** The layout hash the module was built for; the header holds it at +8. */
  layout_hash(): number;
  /** Compresses nBlocks 64-byte blocks at data into the 32-byte state at state. Returns a status; adds nBlocks to counter sha256Blocks. */
  sk_sha256_compress(ctx: number, state: number, data: number, nBlocks: number): number;
  /** The self-test checksum of nWords u16 words at data (0 on a bad argument; read lastError). Adds nWords to counter checksumWords. */
  tk_checksum_u16(ctx: number, data: number, nWords: number): number;
  /** The stack probe of plan 4.2: the mismatch count, 0 expected (0 on a bad argument; read lastError). Adds depth x 2,048 to counter stackProbeReads. */
  tk_stack_probe(ctx: number, depth: number, seed: number): number;
  /** Decodes one tile of a grid file by the TileCodecParams at params. Returns a status; corrupt for a damaged payload or another CRC. Adds to counters tilesDecoded, decodeBytesIn and decodeBytesOut. */
  tk_tile_decode(ctx: number, params: number): number;
  /** Applies the predictor of the TileCodecParams at params to a tile, ready to compress. Returns a status. */
  tk_tile_filter(ctx: number, params: number): number;
  /** The CRC-32 of length bytes at offset (0 on a bad argument; read lastError). */
  tk_crc32(ctx: number, offset: number, length: number): number;
  /** Makes one tile from the four below it by the PyramidParams at params and writes its PyramidResult. Returns a status; adds the cells of the new tile to counter pyramidCells. */
  tk_pyramid_reduce(ctx: number, params: number): number;
  /** Makes one tile of a finer level from the four coarser tiles under it by the UpsampleParams at params and writes its PyramidResult. Returns a status; adds 1 to counter virtualTiles. */
  tk_tile_upsample(ctx: number, params: number): number;
  /** Answers for each LosPair of the LosParams at params what its ends see of each other, as two LosOut. Returns a status. Adds to counters losRays, losSteps, losEarlyExits, unknownRays and cursorTileSwitches. */
  tk_los_batch(ctx: number, params: number): number;
  /** Writes for each step of the one LosPair of the LosParams at params the height of what blocks and that of the line. Returns a status. Adds to counters losRays, losSteps and cursorTileSwitches. */
  tk_los_profile(ctx: number, params: number): number;
  /** Copies the rows first to end of the window of the ViewshedParams at params from pinned tiles and marks their texels as not computed. Returns a status; adds to counter windowCells. */
  tk_window_build(ctx: number, params: number): number;
  /** Writes the texels of the cells that the sectors first to end of the ViewshedParams at params own, from a window that is built. Returns a status. Adds to counters r2Samples, r2Cells and r2HorizonUpdates. */
  tk_viewshed_r2_sector(ctx: number, params: number): number;
  /** Writes the texels of the rows first to end of the window of the ViewshedParams at params, each by a sight line of its own, from a window that is built without curvature. Returns a status. Adds to counters r3Rays and r3Steps. */
  tk_viewshed_r3_rows(ctx: number, params: number): number;
  /** Writes the class of each texel of the ClassifyParams at params for a target of one height, and a ClassifyResult. Returns a status. */
  tk_classify_clearance(ctx: number, params: number): number;
  /** Writes the slope band of each cell of the tile of the SlopeParams at params, and a SlopeResult. Returns a status. */
  tk_slope_band_tile(ctx: number, params: number): number;
  /** Writes a SampleOut for each station of the line between the two points of the SampleParams at params. Returns a status. */
  tk_profile(ctx: number, params: number): number;
  /** Writes a SampleOut for each point of the SampleParams at params. Returns a status. */
  tk_sample_points(ctx: number, params: number): number;
  /** Counts for each cell of the rows first to end of the area of the ExposureParams at params how many of its viewsheds see it. Returns a status; adds the texels it read to counter exposureCells. */
  tk_exposure_accumulate(ctx: number, params: number): number;
  /** Top of the stack in use; each worker sets it to its own block's stack top after instantiation (WASM-13). */
  readonly __stack_pointer: { value: number };
  /** End of the linker's data and default stack; at most 0x100000 (plan 4.4). */
  readonly __heap_base: { readonly value: number };
}
