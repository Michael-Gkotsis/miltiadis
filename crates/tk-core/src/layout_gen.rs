// GENERATED: by `pnpm tools layout:gen` (packages/tools/src/layout/gen-layout.ts) from packages/domain/src/layout/terrain-regions.layout.ts.
//! The shared memory layout of `docs/formats/memory-layout-v2.md`. Offsets and sizes are in bytes.

/// Version of the layout.
pub const LAYOUT_VERSION: u32 = 0x2;
/// Hash of the layout: the module and the memory must carry the same.
pub const LAYOUT_HASH: u32 = 0xd01315dc;
/// Offset of a region. Static data of the kernel module and the stack in use until a worker sets its own.
pub const REGION_LINKER: u32 = 0x0;
/// Bytes of that region.
pub const REGION_LINKER_BYTES: u32 = 0x100000;
/// Offset of a region. Header, cancel epochs, job board, table of the work heap, job parameters.
pub const REGION_CONTROL: u32 = 0x100000;
/// Bytes of that region.
pub const REGION_CONTROL_BYTES: u32 = 0x100000;
/// Offset of a region. Eight blocks of 2 MiB: private stack, context, scratch.
pub const REGION_WORKER_BLOCKS: u32 = 0x200000;
/// Bytes of that region.
pub const REGION_WORKER_BLOCKS_BYTES: u32 = 0x1000000;
/// Offset of a region. Page table, columns of the tiles, block table.
pub const REGION_TABLES: u32 = 0x1200000;
/// Bytes of that region.
pub const REGION_TABLES_BYTES: u32 = 0xa00000;
/// Offset of a region. Reserved for the regions of M7.
pub const REGION_SIM: u32 = 0x1c00000;
/// Bytes of that region.
pub const REGION_SIM_BYTES: u32 = 0x400000;
/// Offset of 1 x Header. Identity and sizes of this memory.
pub const HEADER: u32 = 0x100000;
/// Offset of 32 x i32. One counter per stream of jobs; a job with an older epoch is cancelled.
pub const CANCEL_EPOCHS: u32 = 0x100040;
/// Offset of 4 x i32. Workers that may take chunks; 1 when all shall end; 1 while a worker runs a background chunk; kernel calls that trapped.
pub const POOL_CONTROL: u32 = 0x1000c0;
/// Offset of 64 x JobSlot. The job board.
pub const JOB_SLOTS: u32 = 0x101000;
/// Offset of 256 x HeapExtent. The used extents of the work heap in ascending order; the first with `pages` 0 ends the list.
pub const HEAP_EXTENTS: u32 = 0x105000;
/// Offset of 524288 x u8. The parameters of job slot i, 8 KiB each.
pub const JOB_PARAMS: u32 = 0x180000;
/// Offset of 917504 x i32. The state of each page: stored planes first, then derived kinds, each with `tilesPerPlane` entries.
pub const PAGE_TABLE: u32 = 0x1200000;
/// Offset of 131072 x i32. Column of the stored pages: base value of the tile.
pub const PAGE_BASE: u32 = 0x1580000;
/// Offset of 131072 x u16. Column: smallest stored value of a valid cell.
pub const PAGE_MIN_Q: u32 = 0x1600000;
/// Offset of 131072 x u16. Column: largest stored value of a valid cell.
pub const PAGE_MAX_Q: u32 = 0x1640000;
/// Offset of 131072 x u32. Column: CRC-32 of the decoded tile.
pub const PAGE_CRC: u32 = 0x1680000;
/// Offset of 131072 x u8. Column: shift of the quantisation.
pub const PAGE_SHIFT: u32 = 0x1700000;
/// Offset of 131072 x u8. Column: flags of the tile, as in the file.
pub const PAGE_FLAGS: u32 = 0x1720000;
/// Offset of 131072 x u8. Column: place of the source by vertical error, 0 the smallest; 15 not stated.
pub const PAGE_SOURCE_RANK: u32 = 0x1740000;
/// Offset of 131072 x u8. Column: predictor and compressor, as in the file.
pub const PAGE_CODEC: u32 = 0x1760000;
/// Offset of 786432 x u32. Column of the derived pages: hash of what the tile was built from.
pub const DERIVED_STAMP: u32 = 0x1780000;
/// Offset of 4096 x BlockEntry. Who owns each block of the tile pool.
pub const BLOCK_TABLE: u32 = 0x1a80000;
/// Offset of 4096 x u8. Column of the blocks: used since the hand of the eviction clock last passed.
pub const BLOCK_REFERENCED: u32 = 0x1a90000;
/// Worker blocks.
pub const WORKER_CAPACITY: u32 = 0x8;
/// Bytes of a worker block.
pub const WORKER_BLOCK_BYTES: u32 = 0x200000;
/// Private stack, at the start of the block, growing down.
pub const STACK_BYTES: u32 = 0x40000;
/// Guard at the low end of the stack.
pub const CANARY_BYTES: u32 = 0x1000;
/// What the guard is filled with.
pub const CANARY_BYTE: u32 = 0xa5;
/// Offset of the context inside a worker block.
pub const CONTEXT_AT: u32 = 0x40000;
/// Offset of the scratch arena inside a worker block.
pub const SCRATCH_AT: u32 = 0x41000;
/// Bytes of the scratch arena, to the end of the block.
pub const SCRATCH_BYTES: u32 = 0x1bf000;
/// A page of WebAssembly memory and of the work heap.
pub const WASM_PAGE_BYTES: u32 = 0x10000;
/// A block of the tile pool.
pub const POOL_BLOCK_BYTES: u32 = 0x80000;
/// Parameters of one job slot.
pub const JOB_PARAMS_BYTES: u32 = 0x2000;
/// Entries of one plane in the page table and the columns.
pub const TILES_PER_PLANE: u32 = 0x4000;
/// Planes of stored tiles: layer kind times 2, plus 1 for max.
pub const STORED_PLANES: u32 = 0x8;
/// Kinds of derived tiles, one plane each.
pub const DERIVED_KINDS: u32 = 0x30;
/// Slot of a counter.
pub const COUNTER_SHA256_BLOCKS: u32 = 0x0;
/// Slot of a counter.
pub const COUNTER_STACK_PROBE_READS: u32 = 0x1;
/// Slot of a counter.
pub const COUNTER_CHECKSUM_WORDS: u32 = 0x2;
/// Slot of a counter.
pub const COUNTER_LOS_RAYS: u32 = 0x8;
/// Slot of a counter.
pub const COUNTER_LOS_STEPS: u32 = 0x9;
/// Slot of a counter.
pub const COUNTER_LOS_EARLY_EXITS: u32 = 0xa;
/// Slot of a counter.
pub const COUNTER_R2_SAMPLES: u32 = 0xb;
/// Slot of a counter.
pub const COUNTER_R2_CELLS: u32 = 0xc;
/// Slot of a counter.
pub const COUNTER_R2_HORIZON_UPDATES: u32 = 0xd;
/// Slot of a counter.
pub const COUNTER_R3_RAYS: u32 = 0xe;
/// Slot of a counter.
pub const COUNTER_R3_STEPS: u32 = 0xf;
/// Slot of a counter.
pub const COUNTER_DIVISIONS: u32 = 0x10;
/// Slot of a counter.
pub const COUNTER_WINDOW_CELLS: u32 = 0x11;
/// Slot of a counter.
pub const COUNTER_CURSOR_TILE_SWITCHES: u32 = 0x12;
/// Slot of a counter.
pub const COUNTER_TILES_DECODED: u32 = 0x13;
/// Slot of a counter.
pub const COUNTER_DECODE_BYTES_IN: u32 = 0x14;
/// Slot of a counter.
pub const COUNTER_DECODE_BYTES_OUT: u32 = 0x15;
/// Slot of a counter.
pub const COUNTER_SLOPE_CELLS: u32 = 0x16;
/// Slot of a counter.
pub const COUNTER_UNKNOWN_RAYS: u32 = 0x17;
/// Slot of a counter.
pub const COUNTER_VIRTUAL_TILES: u32 = 0x18;
/// Slot of a counter.
pub const COUNTER_PYRAMID_CELLS: u32 = 0x19;
/// Slot of a counter.
pub const COUNTER_KERNEL_CALLS: u32 = 0x1a;
/// Slot of a counter.
pub const COUNTER_EXPOSURE_CELLS: u32 = 0x1b;

/// The control header.
#[repr(C)]
pub struct Header {
    /// "TKM0".
    pub magic: u32,
    /// Version of this layout.
    pub layout_version: u32,
    /// Hash of this layout.
    pub layout_hash: u32,
    /// Version of the export list of the module.
    pub abi_version: u32,
    /// Worker blocks.
    pub worker_capacity: u32,
    /// Bytes of one worker block.
    pub worker_block_bytes: u32,
    /// Offset of block 0.
    pub worker_blocks_offset: u32,
    /// Pages of 64 KiB in the whole memory.
    pub memory_pages: u32,
    /// Offset of the tile pool.
    pub tile_pool_offset: u32,
    /// Blocks of 512 KiB in the tile pool.
    pub tile_pool_blocks: u32,
    /// Offset of the work heap.
    pub work_heap_offset: u32,
    /// Pages of 64 KiB in the work heap.
    pub work_heap_pages: u32,
    /// Workers attached so far; the old value is the index.
    pub attach_count: i32,
    /// 0 free, 1 held; workers only.
    pub pool_lock: i32,
    /// Workers wait on it; a submitter adds 1 and notifies.
    pub wake_seq: i32,
    /// 0 WebAssembly, 1 TypeScript.
    pub kernel_set: u32,
}
const _: () = assert!(core::mem::size_of::<Header>() == 0x40);

/// The context block of a worker, the first argument of its kernel calls.
#[repr(C)]
pub struct WorkerContext {
    /// Offset of the scratch arena.
    pub scratch_base: u32,
    /// Bytes of the scratch arena.
    pub scratch_bytes: u32,
    /// Status of the last call.
    pub last_error: u32,
    /// Index of the worker.
    pub worker_index: u32,
    /// Most scratch bytes in use by any call.
    pub scratch_high_water: u32,
    /// Operation counters, by slot.
    pub counters: [u32; 48],
    /// Zero.
    pub reserved: [u32; 971],
}
const _: () = assert!(core::mem::size_of::<WorkerContext>() == 0x1000);

/// One job of the board.
#[repr(C)]
pub struct JobSlot {
    /// 0 free, 1 filling, 2 ready, 3 running, 4 done, 5 cancelled, 6 failed.
    pub state: i32,
    /// Number of the job.
    pub job_id: u32,
    /// What the job computes.
    pub kind: u8,
    /// Class of urgency.
    pub priority: u8,
    /// Index of its cancel epoch.
    pub stream: u8,
    /// Flags of the kind.
    pub flags: u8,
    /// Epoch of the stream at submission.
    pub epoch: i32,
    /// Order of submission.
    pub seq: u32,
    /// Offset of the parameters.
    pub params_offset: u32,
    /// Phases, 1 to 4.
    pub phase_count: u32,
    /// Chunks of each phase.
    pub chunk_count: [u32; 4],
    /// Use of the slot, ended, closed, phase, next chunk (`job-board.ts`).
    pub claim: i32,
    /// Zero.
    pub unused: i32,
    /// Chunks of the phase that are done.
    pub done_chunks: i32,
    /// Status of the kernel that failed first.
    pub status: u32,
    /// One bit per done chunk of the last phase.
    pub done_mask: [i32; 4],
    /// Zero.
    pub reserved: [u32; 45],
}
const _: () = assert!(core::mem::size_of::<JobSlot>() == 0x100);

/// A used extent of the work heap.
#[repr(C)]
pub struct HeapExtent {
    /// First page, counted from the start of the heap.
    pub page: u32,
    /// Pages; 0 ends the list.
    pub pages: u32,
    /// Number of the consumer that holds it.
    pub owner: u32,
    /// Zero.
    pub reserved: u32,
}
const _: () = assert!(core::mem::size_of::<HeapExtent>() == 0x10);

/// A block of the tile pool: one tile of 16 bits or two of 8 bits.
#[repr(C)]
pub struct BlockEntry {
    /// Page index + 1 of the tile in the first half, or 0.
    pub owner_a: i32,
    /// The same for the second half.
    pub owner_b: i32,
    /// Pins on the first half.
    pub pins_a: i32,
    /// Pins on the second half.
    pub pins_b: i32,
}
const _: () = assert!(core::mem::size_of::<BlockEntry>() == 0x10);

/// Parameters of the decoding and of the filtering of one tile.
#[repr(C)]
pub struct TileCodecParams {
    /// Offset of the payload; of the tile when filtering.
    pub src: u32,
    /// Bytes at `src`.
    pub src_bytes: u32,
    /// Offset of the tile; of the filtered bytes when filtering.
    pub dst: u32,
    /// Bytes at `dst`, a whole number of rows.
    pub dst_bytes: u32,
    /// Offset of `dstBytes` bytes of scratch, used by predictor 2 when decoding.
    pub staging: u32,
    /// Cells of a row.
    pub cols: u32,
    /// 2 or 1.
    pub cell_bytes: u32,
    /// As in the file: predictor + 16 x compressor.
    pub codec: u32,
    /// 1 to compare the decoded bytes with `crc`.
    pub check_crc: u32,
    /// Expected CRC-32 of the decoded bytes.
    pub crc: u32,
}
const _: () = assert!(core::mem::size_of::<TileCodecParams>() == 0x28);

/// Parameters of the making of one tile from the four below it.
#[repr(C)]
pub struct PyramidParams {
    /// Offset of the new tile.
    pub dst: u32,
    /// Offset of the `PyramidResult` to write.
    pub result: u32,
    /// Cells of a row, even; every tile is square.
    pub cols: u32,
    /// 2 or 1.
    pub cell_bytes: u32,
    /// 0 mean, 1 highest; cells of one byte take only 1.
    pub rule: u32,
    /// Offset of the south-west tile; 0 when no cell of it has a value.
    pub sw_src: u32,
    /// Its base.
    pub sw_base: i32,
    /// Its shift.
    pub sw_shift: u32,
    /// Offset of the south-east tile; 0 when no cell of it has a value.
    pub se_src: u32,
    /// Its base.
    pub se_base: i32,
    /// Its shift.
    pub se_shift: u32,
    /// Offset of the north-west tile; 0 when no cell of it has a value.
    pub nw_src: u32,
    /// Its base.
    pub nw_base: i32,
    /// Its shift.
    pub nw_shift: u32,
    /// Offset of the north-east tile; 0 when no cell of it has a value.
    pub ne_src: u32,
    /// Its base.
    pub ne_base: i32,
    /// Its shift.
    pub ne_shift: u32,
}
const _: () = assert!(core::mem::size_of::<PyramidParams>() == 0x44);

/// What the index entry of a tile made by the pyramid kernel says.
#[repr(C)]
pub struct PyramidResult {
    /// Centimetres of the value 0.
    pub base: i32,
    /// Binary logarithm of the centimetres in one step.
    pub shift: u32,
    /// Smallest value; the no-data code when no cell has one.
    pub min_q: u32,
    /// Largest value; the no-data code when no cell has one.
    pub max_q: u32,
    /// Cells that have a value.
    pub valid: u32,
}
const _: () = assert!(core::mem::size_of::<PyramidResult>() == 0x14);

/// Parameters of the making of one tile from the coarser tiles under it.
#[repr(C)]
pub struct UpsampleParams {
    /// Offset of the new tile.
    pub dst: u32,
    /// Offset of the `PyramidResult` to write.
    pub result: u32,
    /// Cells of a row; every tile is square.
    pub cols: u32,
    /// 2 for heights, 1 for values taken as they are.
    pub cell_bytes: u32,
    /// Levels between the new tile and its sources, 1 to 8.
    pub steps: u32,
    /// Fine cells from the west edge of the first source.
    pub col0: u32,
    /// Fine cells from its south edge.
    pub row0: u32,
    /// Last coarse column inside the frame.
    pub last_col: u32,
    /// Last coarse row inside the frame.
    pub last_row: u32,
    /// Offset of a source tile; 0 without cells.
    pub sw_src: u32,
    /// Its base; without cells, the one height.
    pub sw_base: i32,
    /// Its shift; 255 when it has no value at all.
    pub sw_shift: u32,
    /// Offset of a source tile; 0 without cells.
    pub se_src: u32,
    /// Its base; without cells, the one height.
    pub se_base: i32,
    /// Its shift; 255 when it has no value at all.
    pub se_shift: u32,
    /// Offset of a source tile; 0 without cells.
    pub nw_src: u32,
    /// Its base; without cells, the one height.
    pub nw_base: i32,
    /// Its shift; 255 when it has no value at all.
    pub nw_shift: u32,
    /// Offset of a source tile; 0 without cells.
    pub ne_src: u32,
    /// Its base; without cells, the one height.
    pub ne_base: i32,
    /// Its shift; 255 when it has no value at all.
    pub ne_shift: u32,
    /// Zero.
    pub reserved: u32,
}
const _: () = assert!(core::mem::size_of::<UpsampleParams>() == 0x58);

/// Two cells between which a sight line runs; heights in millimetres above the ground.
#[repr(C)]
pub struct LosPair {
    /// Column of A at the level of the call.
    pub ax: i32,
    /// Row of A.
    pub ay: i32,
    /// Column of B.
    pub bx: i32,
    /// Row of B.
    pub by: i32,
    /// Eye at A.
    pub eye_a_mm: i32,
    /// Top of the target at B.
    pub tgt_b_mm: i32,
    /// Eye at B; below 0 when B does not look back.
    pub eye_b_mm: i32,
    /// Top of the target at A, for the look back.
    pub tgt_a_mm: i32,
}
const _: () = assert!(core::mem::size_of::<LosPair>() == 0x20);

/// What one end sees of the other. All 0 but `flags` and `steps` when it is not known.
#[repr(C)]
pub struct LosOut {
    /// Smallest gap between line and terrain; below 0 when hidden.
    pub min_clear_mm: i32,
    /// Height above the ground from which a target is seen.
    pub required_mm: i32,
    /// Step of the smallest gap, counted from the eye.
    pub crit_step: u16,
    /// First step that stands in the line; 0 for none.
    pub first_block_step: u16,
    /// `LOS_FLAG` bits.
    pub flags: u8,
    /// Largest source rank of the tiles that were read.
    pub rank: u8,
    /// Step at which the walk ended, counted from A.
    pub steps: u16,
}
const _: () = assert!(core::mem::size_of::<LosOut>() == 0x10);

/// Parameters of a batch of sight lines, and of the profile of one. The tiles are pinned.
#[repr(C)]
pub struct LosParams {
    /// Offset of the `LosPair` records.
    pub pairs: u32,
    /// Pairs; 1 for a profile.
    pub count: u32,
    /// Offset of two `LosOut` for each pair, A first; of two words for each step of a profile.
    pub out: u32,
    /// Bytes at `out`, exactly as many as the call writes.
    pub out_bytes: u32,
    /// Offset of 16 words: the margin of each source rank.
    pub margins: u32,
    /// Cells of the frame at the level, west to east.
    pub cols: u32,
    /// The same, south to north.
    pub rows: u32,
    /// Side of a cell at the level.
    pub cell_mm: u32,
    /// Page of the first elevation tile of the level.
    pub ground_page: u32,
    /// The same for what stands on the ground; 0xffffffff for bare ground.
    pub surface_page: u32,
    /// The same for trees, which then do not block; 0xffffffff when they do.
    pub canopy_page: u32,
    /// Bit 0 curvature, bit 1 stop when hidden for certain.
    pub flags: u32,
}
const _: () = assert!(core::mem::size_of::<LosParams>() == 0x30);

/// Parameters of a viewshed: of the building of its window, and of the answers by rays and by sight lines. The tiles are pinned.
#[repr(C)]
pub struct ViewshedParams {
    /// Page of the first elevation tile of the level; of the highest cells with flag bit 2.
    pub ground_page: u32,
    /// The same for what stands on the ground; 0xffffffff for bare ground.
    pub surface_page: u32,
    /// The same for trees, which then do not block; 0xffffffff when they do.
    pub canopy_page: u32,
    /// With flag bit 2, page of the first tile of the elevation itself, for the ground under a cell.
    pub mean_page: u32,
    /// Cells of the frame at the level, west to east.
    pub cols: u32,
    /// The same, south to north.
    pub rows: u32,
    /// Side of a cell at the level.
    pub cell_mm: u32,
    /// Bit 0 curvature, bit 1 limits, bit 2 highest cells.
    pub flags: u32,
    /// Column of the observer on the frame.
    pub obs_col: u32,
    /// Row of the observer.
    pub obs_row: u32,
    /// Eye of the observer above the ground.
    pub eye_mm: u32,
    /// Radius, 1 to 2,048 cells.
    pub radius_cells: u32,
    /// Cells nearer than this are left out.
    pub inner_radius_cells: u32,
    /// Vector to the left limit, east; the view goes clockwise from left to right.
    pub lim_lx: i32,
    /// The same, north.
    pub lim_ly: i32,
    /// Vector to the right limit, east.
    pub lim_rx: i32,
    /// The same, north.
    pub lim_ry: i32,
    /// First column of the window, which holds the observer and at most the radius around it.
    pub win_col: u32,
    /// First row of the window.
    pub win_row: u32,
    /// Columns of the window.
    pub win_cols: u32,
    /// Rows of the window.
    pub win_rows: u32,
    /// Offset of an `i32` for each cell of the window: height of what blocks.
    pub blk: u32,
    /// Offset of a `u8` for each cell: what stands there; with flag bit 2 of an `i32`, the ground.
    pub obj: u32,
    /// Offset of a `u8` for each tile that the window touches: largest source rank.
    pub ranks: u32,
    /// Offset of a `u32` for each cell: the texel.
    pub out: u32,
    /// Parts into which each eighth of the circle is cut, 1 to 64.
    pub sectors_per_octant: u32,
    /// First row of the window, or first sector, that the call does.
    pub first: u32,
    /// The one after the last.
    pub end: u32,
    /// By sight lines: top of a target above the ground, for its class; 0xffffffff for none.
    pub target_mm: u32,
    /// With a target, offset of 16 words: the margin of each source rank.
    pub margins: u32,
    /// Zero.
    pub reserved: [u32; 2],
}
const _: () = assert!(core::mem::size_of::<ViewshedParams>() == 0x80);

/// Parameters of the classes of a viewshed for a target of one height.
#[repr(C)]
pub struct ClassifyParams {
    /// Offset of the texels, a `u32` each.
    pub texels: u32,
    /// Texels, at most those of the largest window.
    pub count: u32,
    /// Offset of a `u8` for each: its class.
    pub out: u32,
    /// Offset of the `ClassifyResult` to write.
    pub result: u32,
    /// Top of the target above the ground.
    pub target_mm: u32,
    /// Offset of 16 words: the margin of each source rank.
    pub margins: u32,
}
const _: () = assert!(core::mem::size_of::<ClassifyParams>() == 0x18);

/// Cells of each class.
#[repr(C)]
pub struct ClassifyResult {
    /// Seen for certain.
    pub seen: u32,
    /// Seen or hidden by no more than the margin.
    pub marginal: u32,
    /// Hidden for certain.
    pub hidden: u32,
    /// A height on the way is not known.
    pub unknown: u32,
    /// Outside what was asked for.
    pub not_computed: u32,
}
const _: () = assert!(core::mem::size_of::<ClassifyResult>() == 0x14);

/// One viewshed of a count: its texels and where they lie in the counted area.
#[repr(C)]
pub struct ExposureView {
    /// Offset of the texels, a `u32` each, row by row.
    pub texels: u32,
    /// Texels in a row.
    pub cols: u32,
    /// Rows of texels.
    pub rows: u32,
    /// Column of the area in which the first texel lies.
    pub col: i32,
    /// Row of the area in which the first texel lies.
    pub row: i32,
}
const _: () = assert!(core::mem::size_of::<ExposureView>() == 0x14);

/// Parameters of the count of the observers that see each cell of an area.
#[repr(C)]
pub struct ExposureParams {
    /// Offset of the `ExposureView` records.
    pub views: u32,
    /// How many there are, at most 64.
    pub view_count: u32,
    /// Offset of a `u32` for each cell of the area: how many see it, are uncertain, do not see it, do not know, a byte each from the lowest.
    pub out: u32,
    /// Cells in a row of the area.
    pub cols: u32,
    /// Rows of the area.
    pub rows: u32,
    /// First row that this call counts.
    pub first: u32,
    /// One beyond its last row.
    pub end: u32,
    /// Top of the target above the ground.
    pub target_mm: u32,
    /// Offset of 16 words: the margin of each source rank.
    pub margins: u32,
}
const _: () = assert!(core::mem::size_of::<ExposureParams>() == 0x24);

/// Parameters of the slope bands of one tile.
#[repr(C)]
pub struct SlopeParams {
    /// Page of the first ground tile of the level.
    pub ground_page: u32,
    /// Cells of the frame from west to east, at the level.
    pub cols: u32,
    /// Cells of the frame from south to north.
    pub rows: u32,
    /// Side of a cell.
    pub cell_mm: u32,
    /// Column of the tile.
    pub tile_col: u32,
    /// Row of the tile.
    pub tile_row: u32,
    /// Offset of the tile to write, a `u8` for each cell.
    pub dst: u32,
    /// Offset of the `SlopeResult` to write.
    pub result: u32,
}
const _: () = assert!(core::mem::size_of::<SlopeParams>() == 0x20);

/// What a tile of slope bands holds.
#[repr(C)]
pub struct SlopeResult {
    /// Smallest band; 255 when no cell has one.
    pub least: u32,
    /// Largest band; 255 when no cell has one.
    pub most: u32,
    /// Cells that have a band.
    pub valid: u32,
}
const _: () = assert!(core::mem::size_of::<SlopeResult>() == 0xc);

/// Parameters of heights at points and along a line.
#[repr(C)]
pub struct SampleParams {
    /// Offset of the points, two `i32` each: millimetres east and north of the corner of the frame. A profile has two, its ends.
    pub points: u32,
    /// Points, or stations of the profile, 2 to 2,048.
    pub count: u32,
    /// Offset of the `SampleOut` records, one for each.
    pub out: u32,
    /// Page of the first ground tile of the level.
    pub ground_page: u32,
    /// The same for what stands there; 0xffffffff for none.
    pub surface_page: u32,
    /// The same for trees to look through.
    pub canopy_page: u32,
    /// Cells of the frame from west to east, at the level.
    pub cols: u32,
    /// Cells of the frame from south to north.
    pub rows: u32,
    /// Side of a cell.
    pub cell_mm: u32,
}
const _: () = assert!(core::mem::size_of::<SampleParams>() == 0x24);

/// The ground at a point and what stands there.
#[repr(C)]
pub struct SampleOut {
    /// Height of the ground; 0 when it is not known.
    pub ground_mm: i32,
    /// Height above it of what stands there; 0 when not known.
    pub object_mm: i32,
    /// 1 the ground is not known, 2 what stands there is not.
    pub flags: u8,
    /// Largest source rank of what was read.
    pub rank: u8,
    /// Zero.
    pub reserved: u16,
}
const _: () = assert!(core::mem::size_of::<SampleOut>() == 0xc);
