// GENERATED: by `pnpm tools layout:gen` (packages/tools/src/layout/gen-layout.ts) from packages/domain/src/layout/terrain-regions.layout.ts.

/** Version of the layout. */
export const LAYOUT_VERSION = 2;
/** First word of the header. */
export const LAYOUT_MAGIC = 0x304d4b54;
/** Hash of the layout: the module and the memory must carry the same. */
export const LAYOUT_HASH = 0xd01315dc;

/** The regions of the fixed part: byte offset and size. */
export const REGIONS = {
  /** Static data of the kernel module and the stack in use until a worker sets its own. */
  linker: { offset: 0x0, bytes: 0x100000 },
  /** Header, cancel epochs, job board, table of the work heap, job parameters. */
  control: { offset: 0x100000, bytes: 0x100000 },
  /** Eight blocks of 2 MiB: private stack, context, scratch. */
  workerBlocks: { offset: 0x200000, bytes: 0x1000000 },
  /** Page table, columns of the tiles, block table. */
  tables: { offset: 0x1200000, bytes: 0xa00000 },
  /** Reserved for the regions of M7. */
  sim: { offset: 0x1c00000, bytes: 0x400000 },
} as const;

/** Bytes of the fixed part; the tile pool starts here. */
export const FIXED_BYTES = 0x2000000;

/** The arrays inside the regions: byte offset in the memory and number of elements. */
export const PARTS = {
  /** Header: Identity and sizes of this memory. */
  header: { offset: 0x100000, count: 1 },
  /** i32: One counter per stream of jobs; a job with an older epoch is cancelled. */
  cancelEpochs: { offset: 0x100040, count: 32 },
  /** i32: Workers that may take chunks; 1 when all shall end; 1 while a worker runs a background chunk; kernel calls that trapped. */
  poolControl: { offset: 0x1000c0, count: 4 },
  /** JobSlot: The job board. */
  jobSlots: { offset: 0x101000, count: 64 },
  /** HeapExtent: The used extents of the work heap in ascending order; the first with `pages` 0 ends the list. */
  heapExtents: { offset: 0x105000, count: 256 },
  /** u8: The parameters of job slot i, 8 KiB each. */
  jobParams: { offset: 0x180000, count: 524288 },
  /** i32: The state of each page: stored planes first, then derived kinds, each with `tilesPerPlane` entries. */
  pageTable: { offset: 0x1200000, count: 917504 },
  /** i32: Column of the stored pages: base value of the tile. */
  pageBase: { offset: 0x1580000, count: 131072 },
  /** u16: Column: smallest stored value of a valid cell. */
  pageMinQ: { offset: 0x1600000, count: 131072 },
  /** u16: Column: largest stored value of a valid cell. */
  pageMaxQ: { offset: 0x1640000, count: 131072 },
  /** u32: Column: CRC-32 of the decoded tile. */
  pageCrc: { offset: 0x1680000, count: 131072 },
  /** u8: Column: shift of the quantisation. */
  pageShift: { offset: 0x1700000, count: 131072 },
  /** u8: Column: flags of the tile, as in the file. */
  pageFlags: { offset: 0x1720000, count: 131072 },
  /** u8: Column: place of the source by vertical error, 0 the smallest; 15 not stated. */
  pageSourceRank: { offset: 0x1740000, count: 131072 },
  /** u8: Column: predictor and compressor, as in the file. */
  pageCodec: { offset: 0x1760000, count: 131072 },
  /** u32: Column of the derived pages: hash of what the tile was built from. */
  derivedStamp: { offset: 0x1780000, count: 786432 },
  /** BlockEntry: Who owns each block of the tile pool. */
  blockTable: { offset: 0x1a80000, count: 4096 },
  /** u8: Column of the blocks: used since the hand of the eviction clock last passed. */
  blockReferenced: { offset: 0x1a90000, count: 4096 },
} as const;

/** The control header. Byte offsets of the fields; `BYTES` is the size. */
export const HEADER = {
  BYTES: 0x40,
  /** u32: "TKM0". */
  magic: 0x0,
  /** u32: Version of this layout. */
  layoutVersion: 0x4,
  /** u32: Hash of this layout. */
  layoutHash: 0x8,
  /** u32: Version of the export list of the module. */
  abiVersion: 0xc,
  /** u32: Worker blocks. */
  workerCapacity: 0x10,
  /** u32: Bytes of one worker block. */
  workerBlockBytes: 0x14,
  /** u32: Offset of block 0. */
  workerBlocksOffset: 0x18,
  /** u32: Pages of 64 KiB in the whole memory. */
  memoryPages: 0x1c,
  /** u32: Offset of the tile pool. */
  tilePoolOffset: 0x20,
  /** u32: Blocks of 512 KiB in the tile pool. */
  tilePoolBlocks: 0x24,
  /** u32: Offset of the work heap. */
  workHeapOffset: 0x28,
  /** u32: Pages of 64 KiB in the work heap. */
  workHeapPages: 0x2c,
  /** i32: Workers attached so far; the old value is the index. */
  attachCount: 0x30,
  /** i32: 0 free, 1 held; workers only. */
  poolLock: 0x34,
  /** i32: Workers wait on it; a submitter adds 1 and notifies. */
  wakeSeq: 0x38,
  /** u32: 0 WebAssembly, 1 TypeScript. */
  kernelSet: 0x3c,
} as const;

/** The context block of a worker, the first argument of its kernel calls. Byte offsets of the fields; `BYTES` is the size. */
export const WORKER_CONTEXT = {
  BYTES: 0x1000,
  /** u32: Offset of the scratch arena. */
  scratchBase: 0x0,
  /** u32: Bytes of the scratch arena. */
  scratchBytes: 0x4,
  /** u32: Status of the last call. */
  lastError: 0x8,
  /** u32: Index of the worker. */
  workerIndex: 0xc,
  /** u32: Most scratch bytes in use by any call. */
  scratchHighWater: 0x10,
  /** u32 x 48: Operation counters, by slot. */
  counters: 0x14,
  /** u32 x 971: Zero. */
  reserved: 0xd4,
} as const;

/** One job of the board. Byte offsets of the fields; `BYTES` is the size. */
export const JOB_SLOT = {
  BYTES: 0x100,
  /** i32: 0 free, 1 filling, 2 ready, 3 running, 4 done, 5 cancelled, 6 failed. */
  state: 0x0,
  /** u32: Number of the job. */
  jobId: 0x4,
  /** u8: What the job computes. */
  kind: 0x8,
  /** u8: Class of urgency. */
  priority: 0x9,
  /** u8: Index of its cancel epoch. */
  stream: 0xa,
  /** u8: Flags of the kind. */
  flags: 0xb,
  /** i32: Epoch of the stream at submission. */
  epoch: 0xc,
  /** u32: Order of submission. */
  seq: 0x10,
  /** u32: Offset of the parameters. */
  paramsOffset: 0x14,
  /** u32: Phases, 1 to 4. */
  phaseCount: 0x18,
  /** u32 x 4: Chunks of each phase. */
  chunkCount: 0x1c,
  /** i32: Use of the slot, ended, closed, phase, next chunk (`job-board.ts`). */
  claim: 0x2c,
  /** i32: Zero. */
  unused: 0x30,
  /** i32: Chunks of the phase that are done. */
  doneChunks: 0x34,
  /** u32: Status of the kernel that failed first. */
  status: 0x38,
  /** i32 x 4: One bit per done chunk of the last phase. */
  doneMask: 0x3c,
  /** u32 x 45: Zero. */
  reserved: 0x4c,
} as const;

/** A used extent of the work heap. Byte offsets of the fields; `BYTES` is the size. */
export const HEAP_EXTENT = {
  BYTES: 0x10,
  /** u32: First page, counted from the start of the heap. */
  page: 0x0,
  /** u32: Pages; 0 ends the list. */
  pages: 0x4,
  /** u32: Number of the consumer that holds it. */
  owner: 0x8,
  /** u32: Zero. */
  reserved: 0xc,
} as const;

/** A block of the tile pool: one tile of 16 bits or two of 8 bits. Byte offsets of the fields; `BYTES` is the size. */
export const BLOCK_ENTRY = {
  BYTES: 0x10,
  /** i32: Page index + 1 of the tile in the first half, or 0. */
  ownerA: 0x0,
  /** i32: The same for the second half. */
  ownerB: 0x4,
  /** i32: Pins on the first half. */
  pinsA: 0x8,
  /** i32: Pins on the second half. */
  pinsB: 0xc,
} as const;

/** Parameters of the decoding and of the filtering of one tile. Byte offsets of the fields; `BYTES` is the size. */
export const TILE_CODEC_PARAMS = {
  BYTES: 0x28,
  /** u32: Offset of the payload; of the tile when filtering. */
  src: 0x0,
  /** u32: Bytes at `src`. */
  srcBytes: 0x4,
  /** u32: Offset of the tile; of the filtered bytes when filtering. */
  dst: 0x8,
  /** u32: Bytes at `dst`, a whole number of rows. */
  dstBytes: 0xc,
  /** u32: Offset of `dstBytes` bytes of scratch, used by predictor 2 when decoding. */
  staging: 0x10,
  /** u32: Cells of a row. */
  cols: 0x14,
  /** u32: 2 or 1. */
  cellBytes: 0x18,
  /** u32: As in the file: predictor + 16 x compressor. */
  codec: 0x1c,
  /** u32: 1 to compare the decoded bytes with `crc`. */
  checkCrc: 0x20,
  /** u32: Expected CRC-32 of the decoded bytes. */
  crc: 0x24,
} as const;

/** Parameters of the making of one tile from the four below it. Byte offsets of the fields; `BYTES` is the size. */
export const PYRAMID_PARAMS = {
  BYTES: 0x44,
  /** u32: Offset of the new tile. */
  dst: 0x0,
  /** u32: Offset of the `PyramidResult` to write. */
  result: 0x4,
  /** u32: Cells of a row, even; every tile is square. */
  cols: 0x8,
  /** u32: 2 or 1. */
  cellBytes: 0xc,
  /** u32: 0 mean, 1 highest; cells of one byte take only 1. */
  rule: 0x10,
  /** u32: Offset of the south-west tile; 0 when no cell of it has a value. */
  swSrc: 0x14,
  /** i32: Its base. */
  swBase: 0x18,
  /** u32: Its shift. */
  swShift: 0x1c,
  /** u32: Offset of the south-east tile; 0 when no cell of it has a value. */
  seSrc: 0x20,
  /** i32: Its base. */
  seBase: 0x24,
  /** u32: Its shift. */
  seShift: 0x28,
  /** u32: Offset of the north-west tile; 0 when no cell of it has a value. */
  nwSrc: 0x2c,
  /** i32: Its base. */
  nwBase: 0x30,
  /** u32: Its shift. */
  nwShift: 0x34,
  /** u32: Offset of the north-east tile; 0 when no cell of it has a value. */
  neSrc: 0x38,
  /** i32: Its base. */
  neBase: 0x3c,
  /** u32: Its shift. */
  neShift: 0x40,
} as const;

/** What the index entry of a tile made by the pyramid kernel says. Byte offsets of the fields; `BYTES` is the size. */
export const PYRAMID_RESULT = {
  BYTES: 0x14,
  /** i32: Centimetres of the value 0. */
  base: 0x0,
  /** u32: Binary logarithm of the centimetres in one step. */
  shift: 0x4,
  /** u32: Smallest value; the no-data code when no cell has one. */
  minQ: 0x8,
  /** u32: Largest value; the no-data code when no cell has one. */
  maxQ: 0xc,
  /** u32: Cells that have a value. */
  valid: 0x10,
} as const;

/** Parameters of the making of one tile from the coarser tiles under it. Byte offsets of the fields; `BYTES` is the size. */
export const UPSAMPLE_PARAMS = {
  BYTES: 0x58,
  /** u32: Offset of the new tile. */
  dst: 0x0,
  /** u32: Offset of the `PyramidResult` to write. */
  result: 0x4,
  /** u32: Cells of a row; every tile is square. */
  cols: 0x8,
  /** u32: 2 for heights, 1 for values taken as they are. */
  cellBytes: 0xc,
  /** u32: Levels between the new tile and its sources, 1 to 8. */
  steps: 0x10,
  /** u32: Fine cells from the west edge of the first source. */
  col0: 0x14,
  /** u32: Fine cells from its south edge. */
  row0: 0x18,
  /** u32: Last coarse column inside the frame. */
  lastCol: 0x1c,
  /** u32: Last coarse row inside the frame. */
  lastRow: 0x20,
  /** u32: Offset of a source tile; 0 without cells. */
  swSrc: 0x24,
  /** i32: Its base; without cells, the one height. */
  swBase: 0x28,
  /** u32: Its shift; 255 when it has no value at all. */
  swShift: 0x2c,
  /** u32: Offset of a source tile; 0 without cells. */
  seSrc: 0x30,
  /** i32: Its base; without cells, the one height. */
  seBase: 0x34,
  /** u32: Its shift; 255 when it has no value at all. */
  seShift: 0x38,
  /** u32: Offset of a source tile; 0 without cells. */
  nwSrc: 0x3c,
  /** i32: Its base; without cells, the one height. */
  nwBase: 0x40,
  /** u32: Its shift; 255 when it has no value at all. */
  nwShift: 0x44,
  /** u32: Offset of a source tile; 0 without cells. */
  neSrc: 0x48,
  /** i32: Its base; without cells, the one height. */
  neBase: 0x4c,
  /** u32: Its shift; 255 when it has no value at all. */
  neShift: 0x50,
  /** u32: Zero. */
  reserved: 0x54,
} as const;

/** Two cells between which a sight line runs; heights in millimetres above the ground. Byte offsets of the fields; `BYTES` is the size. */
export const LOS_PAIR = {
  BYTES: 0x20,
  /** i32: Column of A at the level of the call. */
  ax: 0x0,
  /** i32: Row of A. */
  ay: 0x4,
  /** i32: Column of B. */
  bx: 0x8,
  /** i32: Row of B. */
  by: 0xc,
  /** i32: Eye at A. */
  eyeAMm: 0x10,
  /** i32: Top of the target at B. */
  tgtBMm: 0x14,
  /** i32: Eye at B; below 0 when B does not look back. */
  eyeBMm: 0x18,
  /** i32: Top of the target at A, for the look back. */
  tgtAMm: 0x1c,
} as const;

/** What one end sees of the other. All 0 but `flags` and `steps` when it is not known. Byte offsets of the fields; `BYTES` is the size. */
export const LOS_OUT = {
  BYTES: 0x10,
  /** i32: Smallest gap between line and terrain; below 0 when hidden. */
  minClearMm: 0x0,
  /** i32: Height above the ground from which a target is seen. */
  requiredMm: 0x4,
  /** u16: Step of the smallest gap, counted from the eye. */
  critStep: 0x8,
  /** u16: First step that stands in the line; 0 for none. */
  firstBlockStep: 0xa,
  /** u8: `LOS_FLAG` bits. */
  flags: 0xc,
  /** u8: Largest source rank of the tiles that were read. */
  rank: 0xd,
  /** u16: Step at which the walk ended, counted from A. */
  steps: 0xe,
} as const;

/** Parameters of a batch of sight lines, and of the profile of one. The tiles are pinned. Byte offsets of the fields; `BYTES` is the size. */
export const LOS_PARAMS = {
  BYTES: 0x30,
  /** u32: Offset of the `LosPair` records. */
  pairs: 0x0,
  /** u32: Pairs; 1 for a profile. */
  count: 0x4,
  /** u32: Offset of two `LosOut` for each pair, A first; of two words for each step of a profile. */
  out: 0x8,
  /** u32: Bytes at `out`, exactly as many as the call writes. */
  outBytes: 0xc,
  /** u32: Offset of 16 words: the margin of each source rank. */
  margins: 0x10,
  /** u32: Cells of the frame at the level, west to east. */
  cols: 0x14,
  /** u32: The same, south to north. */
  rows: 0x18,
  /** u32: Side of a cell at the level. */
  cellMm: 0x1c,
  /** u32: Page of the first elevation tile of the level. */
  groundPage: 0x20,
  /** u32: The same for what stands on the ground; 0xffffffff for bare ground. */
  surfacePage: 0x24,
  /** u32: The same for trees, which then do not block; 0xffffffff when they do. */
  canopyPage: 0x28,
  /** u32: Bit 0 curvature, bit 1 stop when hidden for certain. */
  flags: 0x2c,
} as const;

/** Parameters of a viewshed: of the building of its window, and of the answers by rays and by sight lines. The tiles are pinned. Byte offsets of the fields; `BYTES` is the size. */
export const VIEWSHED_PARAMS = {
  BYTES: 0x80,
  /** u32: Page of the first elevation tile of the level; of the highest cells with flag bit 2. */
  groundPage: 0x0,
  /** u32: The same for what stands on the ground; 0xffffffff for bare ground. */
  surfacePage: 0x4,
  /** u32: The same for trees, which then do not block; 0xffffffff when they do. */
  canopyPage: 0x8,
  /** u32: With flag bit 2, page of the first tile of the elevation itself, for the ground under a cell. */
  meanPage: 0xc,
  /** u32: Cells of the frame at the level, west to east. */
  cols: 0x10,
  /** u32: The same, south to north. */
  rows: 0x14,
  /** u32: Side of a cell at the level. */
  cellMm: 0x18,
  /** u32: Bit 0 curvature, bit 1 limits, bit 2 highest cells. */
  flags: 0x1c,
  /** u32: Column of the observer on the frame. */
  obsCol: 0x20,
  /** u32: Row of the observer. */
  obsRow: 0x24,
  /** u32: Eye of the observer above the ground. */
  eyeMm: 0x28,
  /** u32: Radius, 1 to 2,048 cells. */
  radiusCells: 0x2c,
  /** u32: Cells nearer than this are left out. */
  innerRadiusCells: 0x30,
  /** i32: Vector to the left limit, east; the view goes clockwise from left to right. */
  limLx: 0x34,
  /** i32: The same, north. */
  limLy: 0x38,
  /** i32: Vector to the right limit, east. */
  limRx: 0x3c,
  /** i32: The same, north. */
  limRy: 0x40,
  /** u32: First column of the window, which holds the observer and at most the radius around it. */
  winCol: 0x44,
  /** u32: First row of the window. */
  winRow: 0x48,
  /** u32: Columns of the window. */
  winCols: 0x4c,
  /** u32: Rows of the window. */
  winRows: 0x50,
  /** u32: Offset of an `i32` for each cell of the window: height of what blocks. */
  blk: 0x54,
  /** u32: Offset of a `u8` for each cell: what stands there; with flag bit 2 of an `i32`, the ground. */
  obj: 0x58,
  /** u32: Offset of a `u8` for each tile that the window touches: largest source rank. */
  ranks: 0x5c,
  /** u32: Offset of a `u32` for each cell: the texel. */
  out: 0x60,
  /** u32: Parts into which each eighth of the circle is cut, 1 to 64. */
  sectorsPerOctant: 0x64,
  /** u32: First row of the window, or first sector, that the call does. */
  first: 0x68,
  /** u32: The one after the last. */
  end: 0x6c,
  /** u32: By sight lines: top of a target above the ground, for its class; 0xffffffff for none. */
  targetMm: 0x70,
  /** u32: With a target, offset of 16 words: the margin of each source rank. */
  margins: 0x74,
  /** u32 x 2: Zero. */
  reserved: 0x78,
} as const;

/** Parameters of the classes of a viewshed for a target of one height. Byte offsets of the fields; `BYTES` is the size. */
export const CLASSIFY_PARAMS = {
  BYTES: 0x18,
  /** u32: Offset of the texels, a `u32` each. */
  texels: 0x0,
  /** u32: Texels, at most those of the largest window. */
  count: 0x4,
  /** u32: Offset of a `u8` for each: its class. */
  out: 0x8,
  /** u32: Offset of the `ClassifyResult` to write. */
  result: 0xc,
  /** u32: Top of the target above the ground. */
  targetMm: 0x10,
  /** u32: Offset of 16 words: the margin of each source rank. */
  margins: 0x14,
} as const;

/** Cells of each class. Byte offsets of the fields; `BYTES` is the size. */
export const CLASSIFY_RESULT = {
  BYTES: 0x14,
  /** u32: Seen for certain. */
  seen: 0x0,
  /** u32: Seen or hidden by no more than the margin. */
  marginal: 0x4,
  /** u32: Hidden for certain. */
  hidden: 0x8,
  /** u32: A height on the way is not known. */
  unknown: 0xc,
  /** u32: Outside what was asked for. */
  notComputed: 0x10,
} as const;

/** One viewshed of a count: its texels and where they lie in the counted area. Byte offsets of the fields; `BYTES` is the size. */
export const EXPOSURE_VIEW = {
  BYTES: 0x14,
  /** u32: Offset of the texels, a `u32` each, row by row. */
  texels: 0x0,
  /** u32: Texels in a row. */
  cols: 0x4,
  /** u32: Rows of texels. */
  rows: 0x8,
  /** i32: Column of the area in which the first texel lies. */
  col: 0xc,
  /** i32: Row of the area in which the first texel lies. */
  row: 0x10,
} as const;

/** Parameters of the count of the observers that see each cell of an area. Byte offsets of the fields; `BYTES` is the size. */
export const EXPOSURE_PARAMS = {
  BYTES: 0x24,
  /** u32: Offset of the `ExposureView` records. */
  views: 0x0,
  /** u32: How many there are, at most 64. */
  viewCount: 0x4,
  /** u32: Offset of a `u32` for each cell of the area: how many see it, are uncertain, do not see it, do not know, a byte each from the lowest. */
  out: 0x8,
  /** u32: Cells in a row of the area. */
  cols: 0xc,
  /** u32: Rows of the area. */
  rows: 0x10,
  /** u32: First row that this call counts. */
  first: 0x14,
  /** u32: One beyond its last row. */
  end: 0x18,
  /** u32: Top of the target above the ground. */
  targetMm: 0x1c,
  /** u32: Offset of 16 words: the margin of each source rank. */
  margins: 0x20,
} as const;

/** Parameters of the slope bands of one tile. Byte offsets of the fields; `BYTES` is the size. */
export const SLOPE_PARAMS = {
  BYTES: 0x20,
  /** u32: Page of the first ground tile of the level. */
  groundPage: 0x0,
  /** u32: Cells of the frame from west to east, at the level. */
  cols: 0x4,
  /** u32: Cells of the frame from south to north. */
  rows: 0x8,
  /** u32: Side of a cell. */
  cellMm: 0xc,
  /** u32: Column of the tile. */
  tileCol: 0x10,
  /** u32: Row of the tile. */
  tileRow: 0x14,
  /** u32: Offset of the tile to write, a `u8` for each cell. */
  dst: 0x18,
  /** u32: Offset of the `SlopeResult` to write. */
  result: 0x1c,
} as const;

/** What a tile of slope bands holds. Byte offsets of the fields; `BYTES` is the size. */
export const SLOPE_RESULT = {
  BYTES: 0xc,
  /** u32: Smallest band; 255 when no cell has one. */
  least: 0x0,
  /** u32: Largest band; 255 when no cell has one. */
  most: 0x4,
  /** u32: Cells that have a band. */
  valid: 0x8,
} as const;

/** Parameters of heights at points and along a line. Byte offsets of the fields; `BYTES` is the size. */
export const SAMPLE_PARAMS = {
  BYTES: 0x24,
  /** u32: Offset of the points, two `i32` each: millimetres east and north of the corner of the frame. A profile has two, its ends. */
  points: 0x0,
  /** u32: Points, or stations of the profile, 2 to 2,048. */
  count: 0x4,
  /** u32: Offset of the `SampleOut` records, one for each. */
  out: 0x8,
  /** u32: Page of the first ground tile of the level. */
  groundPage: 0xc,
  /** u32: The same for what stands there; 0xffffffff for none. */
  surfacePage: 0x10,
  /** u32: The same for trees to look through. */
  canopyPage: 0x14,
  /** u32: Cells of the frame from west to east, at the level. */
  cols: 0x18,
  /** u32: Cells of the frame from south to north. */
  rows: 0x1c,
  /** u32: Side of a cell. */
  cellMm: 0x20,
} as const;

/** The ground at a point and what stands there. Byte offsets of the fields; `BYTES` is the size. */
export const SAMPLE_OUT = {
  BYTES: 0xc,
  /** i32: Height of the ground; 0 when it is not known. */
  groundMm: 0x0,
  /** i32: Height above it of what stands there; 0 when not known. */
  objectMm: 0x4,
  /** u8: 1 the ground is not known, 2 what stands there is not. */
  flags: 0x8,
  /** u8: Largest source rank of what was read. */
  rank: 0x9,
  /** u16: Zero. */
  reserved: 0xa,
} as const;

/** Other sizes and offsets. */
export const SIZES = {
  /** Worker blocks. */
  workerCapacity: 0x8,
  /** Bytes of a worker block. */
  workerBlockBytes: 0x200000,
  /** Private stack, at the start of the block, growing down. */
  stackBytes: 0x40000,
  /** Guard at the low end of the stack. */
  canaryBytes: 0x1000,
  /** What the guard is filled with. */
  canaryByte: 0xa5,
  /** Offset of the context inside a worker block. */
  contextAt: 0x40000,
  /** Offset of the scratch arena inside a worker block. */
  scratchAt: 0x41000,
  /** Bytes of the scratch arena, to the end of the block. */
  scratchBytes: 0x1bf000,
  /** A page of WebAssembly memory and of the work heap. */
  wasmPageBytes: 0x10000,
  /** A block of the tile pool. */
  poolBlockBytes: 0x80000,
  /** Parameters of one job slot. */
  jobParamsBytes: 0x2000,
  /** Entries of one plane in the page table and the columns. */
  tilesPerPlane: 0x4000,
  /** Planes of stored tiles: layer kind times 2, plus 1 for max. */
  storedPlanes: 0x8,
  /** Kinds of derived tiles, one plane each. */
  derivedKinds: 0x30,
} as const;

/** Slots of the operation counters. */
export const COUNTERS = {
  sha256Blocks: 0,
  stackProbeReads: 1,
  checksumWords: 2,
  losRays: 8,
  losSteps: 9,
  losEarlyExits: 10,
  r2Samples: 11,
  r2Cells: 12,
  r2HorizonUpdates: 13,
  r3Rays: 14,
  r3Steps: 15,
  divisions: 16,
  windowCells: 17,
  cursorTileSwitches: 18,
  tilesDecoded: 19,
  decodeBytesIn: 20,
  decodeBytesOut: 21,
  slopeCells: 22,
  unknownRays: 23,
  virtualTiles: 24,
  pyramidCells: 25,
  kernelCalls: 26,
  exposureCells: 27,
} as const;
