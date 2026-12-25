# Format: shared memory layout (version 2)

The one shared `WebAssembly.Memory` of the terrain kernels: a fixed part of 32 MiB, then the tile pool and the work heap.

<!-- GENERATED: by `pnpm tools layout:gen` from packages/domain/src/layout/terrain-regions.layout.ts. -->

| | |
|---|---|
| Where | Memory only; no file holds it |
| Hash | `0xd01315dc`; a module or a memory with another is refused at attach |
| Source | [terrain-regions.layout.ts](../../packages/domain/src/layout/terrain-regions.layout.ts) |
| Plan | [M2 plan 3.5](../plans/M02-terrain-analysis.md) |

The tile pool starts where the fixed part ends and the work heap where the pool ends. Their sizes follow the memory class and stand in the header.

## Regions

| Offset | Bytes | Region | Writer | Content |
|---|---|---|---|---|
| `0x0` | `0x100000` | `linker` | The linker | Static data of the kernel module and the stack in use until a worker sets its own. |
| `0x100000` | `0x100000` | `control` | By part | Header, cancel epochs, job board, table of the work heap, job parameters. |
| `0x200000` | `0x1000000` | `workerBlocks` | Worker i, block i alone | Eight blocks of 2 MiB: private stack, context, scratch. |
| `0x1200000` | `0xa00000` | `tables` | By part | Page table, columns of the tiles, block table. |
| `0x1c00000` | `0x400000` | `sim` | The simulation worker | Reserved for the regions of M7. |

## Parts

| Offset | Part | Elements | Writer | Content |
|---|---|---|---|---|
| `0x100000` | `header` | Header x 1 | The creator, once; `attachCount`, `poolLock` and `wakeSeq` by workers, atomically | Identity and sizes of this memory. |
| `0x100040` | `cancelEpochs` | i32 x 32 | A submitter, atomically | One counter per stream of jobs; a job with an older epoch is cancelled. |
| `0x1000c0` | `poolControl` | i32 x 4 | The scheduler; word 2 by workers, atomically | Workers that may take chunks; 1 when all shall end; 1 while a worker runs a background chunk; kernel calls that trapped. |
| `0x101000` | `jobSlots` | JobSlot x 64 | The scheduler while filling; then workers, atomically | The job board. |
| `0x105000` | `heapExtents` | HeapExtent x 256 | The thread of the scheduler alone | The used extents of the work heap in ascending order; the first with `pages` 0 ends the list. |
| `0x180000` | `jobParams` | u8 x 524,288 | The scheduler while filling the slot | The parameters of job slot i, 8 KiB each. |
| `0x1200000` | `pageTable` | i32 x 917,504 | Workers, atomically | The state of each page: stored planes first, then derived kinds, each with `tilesPerPlane` entries. |
| `0x1580000` | `pageBase` | i32 x 131,072 | The worker that opens a pack | Column of the stored pages: base value of the tile. |
| `0x1600000` | `pageMinQ` | u16 x 131,072 | As `pageBase` | Column: smallest stored value of a valid cell. |
| `0x1640000` | `pageMaxQ` | u16 x 131,072 | As `pageBase` | Column: largest stored value of a valid cell. |
| `0x1680000` | `pageCrc` | u32 x 131,072 | As `pageBase` | Column: CRC-32 of the decoded tile. |
| `0x1700000` | `pageShift` | u8 x 131,072 | As `pageBase` | Column: shift of the quantisation. |
| `0x1720000` | `pageFlags` | u8 x 131,072 | As `pageBase` | Column: flags of the tile, as in the file. |
| `0x1740000` | `pageSourceRank` | u8 x 131,072 | As `pageBase` | Column: place of the source by vertical error, 0 the smallest; 15 not stated. |
| `0x1760000` | `pageCodec` | u8 x 131,072 | As `pageBase` | Column: predictor and compressor, as in the file. |
| `0x1780000` | `derivedStamp` | u32 x 786,432 | The worker that builds the tile | Column of the derived pages: hash of what the tile was built from. |
| `0x1a80000` | `blockTable` | BlockEntry x 4,096 | Owners under `poolLock`; pins atomically | Who owns each block of the tile pool. |
| `0x1a90000` | `blockReferenced` | u8 x 4,096 | Workers | Column of the blocks: used since the hand of the eviction clock last passed. |

## Records

### Header, 64 bytes

The control header.

| Offset | Type | Field | Meaning |
|---|---|---|---|
| 0 | u32 | `magic` | "TKM0" |
| 4 | u32 | `layoutVersion` | Version of this layout |
| 8 | u32 | `layoutHash` | Hash of this layout |
| 12 | u32 | `abiVersion` | Version of the export list of the module |
| 16 | u32 | `workerCapacity` | Worker blocks |
| 20 | u32 | `workerBlockBytes` | Bytes of one worker block |
| 24 | u32 | `workerBlocksOffset` | Offset of block 0 |
| 28 | u32 | `memoryPages` | Pages of 64 KiB in the whole memory |
| 32 | u32 | `tilePoolOffset` | Offset of the tile pool |
| 36 | u32 | `tilePoolBlocks` | Blocks of 512 KiB in the tile pool |
| 40 | u32 | `workHeapOffset` | Offset of the work heap |
| 44 | u32 | `workHeapPages` | Pages of 64 KiB in the work heap |
| 48 | i32 | `attachCount` | Workers attached so far; the old value is the index |
| 52 | i32 | `poolLock` | 0 free, 1 held; workers only |
| 56 | i32 | `wakeSeq` | Workers wait on it; a submitter adds 1 and notifies |
| 60 | u32 | `kernelSet` | 0 WebAssembly, 1 TypeScript |

### WorkerContext, 4,096 bytes

The context block of a worker, the first argument of its kernel calls.

| Offset | Type | Field | Meaning |
|---|---|---|---|
| 0 | u32 | `scratchBase` | Offset of the scratch arena |
| 4 | u32 | `scratchBytes` | Bytes of the scratch arena |
| 8 | u32 | `lastError` | Status of the last call |
| 12 | u32 | `workerIndex` | Index of the worker |
| 16 | u32 | `scratchHighWater` | Most scratch bytes in use by any call |
| 20 | u32 x 48 | `counters` | Operation counters, by slot |
| 212 | u32 x 971 | `reserved` | Zero |

### JobSlot, 256 bytes

One job of the board.

| Offset | Type | Field | Meaning |
|---|---|---|---|
| 0 | i32 | `state` | 0 free, 1 filling, 2 ready, 3 running, 4 done, 5 cancelled, 6 failed |
| 4 | u32 | `jobId` | Number of the job |
| 8 | u8 | `kind` | What the job computes |
| 9 | u8 | `priority` | Class of urgency |
| 10 | u8 | `stream` | Index of its cancel epoch |
| 11 | u8 | `flags` | Flags of the kind |
| 12 | i32 | `epoch` | Epoch of the stream at submission |
| 16 | u32 | `seq` | Order of submission |
| 20 | u32 | `paramsOffset` | Offset of the parameters |
| 24 | u32 | `phaseCount` | Phases, 1 to 4 |
| 28 | u32 x 4 | `chunkCount` | Chunks of each phase |
| 44 | i32 | `claim` | Use of the slot, ended, closed, phase, next chunk (`job-board.ts`) |
| 48 | i32 | `unused` | Zero |
| 52 | i32 | `doneChunks` | Chunks of the phase that are done |
| 56 | u32 | `status` | Status of the kernel that failed first |
| 60 | i32 x 4 | `doneMask` | One bit per done chunk of the last phase |
| 76 | u32 x 45 | `reserved` | Zero |

### HeapExtent, 16 bytes

A used extent of the work heap.

| Offset | Type | Field | Meaning |
|---|---|---|---|
| 0 | u32 | `page` | First page, counted from the start of the heap |
| 4 | u32 | `pages` | Pages; 0 ends the list |
| 8 | u32 | `owner` | Number of the consumer that holds it |
| 12 | u32 | `reserved` | Zero |

### BlockEntry, 16 bytes

A block of the tile pool: one tile of 16 bits or two of 8 bits.

| Offset | Type | Field | Meaning |
|---|---|---|---|
| 0 | i32 | `ownerA` | Page index + 1 of the tile in the first half, or 0 |
| 4 | i32 | `ownerB` | The same for the second half |
| 8 | i32 | `pinsA` | Pins on the first half |
| 12 | i32 | `pinsB` | Pins on the second half |

### TileCodecParams, 40 bytes

Parameters of the decoding and of the filtering of one tile.

| Offset | Type | Field | Meaning |
|---|---|---|---|
| 0 | u32 | `src` | Offset of the payload; of the tile when filtering |
| 4 | u32 | `srcBytes` | Bytes at `src` |
| 8 | u32 | `dst` | Offset of the tile; of the filtered bytes when filtering |
| 12 | u32 | `dstBytes` | Bytes at `dst`, a whole number of rows |
| 16 | u32 | `staging` | Offset of `dstBytes` bytes of scratch, used by predictor 2 when decoding |
| 20 | u32 | `cols` | Cells of a row |
| 24 | u32 | `cellBytes` | 2 or 1 |
| 28 | u32 | `codec` | As in the file: predictor + 16 x compressor |
| 32 | u32 | `checkCrc` | 1 to compare the decoded bytes with `crc` |
| 36 | u32 | `crc` | Expected CRC-32 of the decoded bytes |

### PyramidParams, 68 bytes

Parameters of the making of one tile from the four below it.

| Offset | Type | Field | Meaning |
|---|---|---|---|
| 0 | u32 | `dst` | Offset of the new tile |
| 4 | u32 | `result` | Offset of the `PyramidResult` to write |
| 8 | u32 | `cols` | Cells of a row, even; every tile is square |
| 12 | u32 | `cellBytes` | 2 or 1 |
| 16 | u32 | `rule` | 0 mean, 1 highest; cells of one byte take only 1 |
| 20 | u32 | `swSrc` | Offset of the south-west tile; 0 when no cell of it has a value |
| 24 | i32 | `swBase` | Its base |
| 28 | u32 | `swShift` | Its shift |
| 32 | u32 | `seSrc` | Offset of the south-east tile; 0 when no cell of it has a value |
| 36 | i32 | `seBase` | Its base |
| 40 | u32 | `seShift` | Its shift |
| 44 | u32 | `nwSrc` | Offset of the north-west tile; 0 when no cell of it has a value |
| 48 | i32 | `nwBase` | Its base |
| 52 | u32 | `nwShift` | Its shift |
| 56 | u32 | `neSrc` | Offset of the north-east tile; 0 when no cell of it has a value |
| 60 | i32 | `neBase` | Its base |
| 64 | u32 | `neShift` | Its shift |

### PyramidResult, 20 bytes

What the index entry of a tile made by the pyramid kernel says.

| Offset | Type | Field | Meaning |
|---|---|---|---|
| 0 | i32 | `base` | Centimetres of the value 0 |
| 4 | u32 | `shift` | Binary logarithm of the centimetres in one step |
| 8 | u32 | `minQ` | Smallest value; the no-data code when no cell has one |
| 12 | u32 | `maxQ` | Largest value; the no-data code when no cell has one |
| 16 | u32 | `valid` | Cells that have a value |

### UpsampleParams, 88 bytes

Parameters of the making of one tile from the coarser tiles under it.

| Offset | Type | Field | Meaning |
|---|---|---|---|
| 0 | u32 | `dst` | Offset of the new tile |
| 4 | u32 | `result` | Offset of the `PyramidResult` to write |
| 8 | u32 | `cols` | Cells of a row; every tile is square |
| 12 | u32 | `cellBytes` | 2 for heights, 1 for values taken as they are |
| 16 | u32 | `steps` | Levels between the new tile and its sources, 1 to 8 |
| 20 | u32 | `col0` | Fine cells from the west edge of the first source |
| 24 | u32 | `row0` | Fine cells from its south edge |
| 28 | u32 | `lastCol` | Last coarse column inside the frame |
| 32 | u32 | `lastRow` | Last coarse row inside the frame |
| 36 | u32 | `swSrc` | Offset of a source tile; 0 without cells |
| 40 | i32 | `swBase` | Its base; without cells, the one height |
| 44 | u32 | `swShift` | Its shift; 255 when it has no value at all |
| 48 | u32 | `seSrc` | Offset of a source tile; 0 without cells |
| 52 | i32 | `seBase` | Its base; without cells, the one height |
| 56 | u32 | `seShift` | Its shift; 255 when it has no value at all |
| 60 | u32 | `nwSrc` | Offset of a source tile; 0 without cells |
| 64 | i32 | `nwBase` | Its base; without cells, the one height |
| 68 | u32 | `nwShift` | Its shift; 255 when it has no value at all |
| 72 | u32 | `neSrc` | Offset of a source tile; 0 without cells |
| 76 | i32 | `neBase` | Its base; without cells, the one height |
| 80 | u32 | `neShift` | Its shift; 255 when it has no value at all |
| 84 | u32 | `reserved` | Zero |

### LosPair, 32 bytes

Two cells between which a sight line runs; heights in millimetres above the ground.

| Offset | Type | Field | Meaning |
|---|---|---|---|
| 0 | i32 | `ax` | Column of A at the level of the call |
| 4 | i32 | `ay` | Row of A |
| 8 | i32 | `bx` | Column of B |
| 12 | i32 | `by` | Row of B |
| 16 | i32 | `eyeAMm` | Eye at A |
| 20 | i32 | `tgtBMm` | Top of the target at B |
| 24 | i32 | `eyeBMm` | Eye at B; below 0 when B does not look back |
| 28 | i32 | `tgtAMm` | Top of the target at A, for the look back |

### LosOut, 16 bytes

What one end sees of the other. All 0 but `flags` and `steps` when it is not known.

| Offset | Type | Field | Meaning |
|---|---|---|---|
| 0 | i32 | `minClearMm` | Smallest gap between line and terrain; below 0 when hidden |
| 4 | i32 | `requiredMm` | Height above the ground from which a target is seen |
| 8 | u16 | `critStep` | Step of the smallest gap, counted from the eye |
| 10 | u16 | `firstBlockStep` | First step that stands in the line; 0 for none |
| 12 | u8 | `flags` | `LOS_FLAG` bits |
| 13 | u8 | `rank` | Largest source rank of the tiles that were read |
| 14 | u16 | `steps` | Step at which the walk ended, counted from A |

### LosParams, 48 bytes

Parameters of a batch of sight lines, and of the profile of one. The tiles are pinned.

| Offset | Type | Field | Meaning |
|---|---|---|---|
| 0 | u32 | `pairs` | Offset of the `LosPair` records |
| 4 | u32 | `count` | Pairs; 1 for a profile |
| 8 | u32 | `out` | Offset of two `LosOut` for each pair, A first; of two words for each step of a profile |
| 12 | u32 | `outBytes` | Bytes at `out`, exactly as many as the call writes |
| 16 | u32 | `margins` | Offset of 16 words: the margin of each source rank |
| 20 | u32 | `cols` | Cells of the frame at the level, west to east |
| 24 | u32 | `rows` | The same, south to north |
| 28 | u32 | `cellMm` | Side of a cell at the level |
| 32 | u32 | `groundPage` | Page of the first elevation tile of the level |
| 36 | u32 | `surfacePage` | The same for what stands on the ground; 0xffffffff for bare ground |
| 40 | u32 | `canopyPage` | The same for trees, which then do not block; 0xffffffff when they do |
| 44 | u32 | `flags` | Bit 0 curvature, bit 1 stop when hidden for certain |

### ViewshedParams, 128 bytes

Parameters of a viewshed: of the building of its window, and of the answers by rays and by sight lines. The tiles are pinned.

| Offset | Type | Field | Meaning |
|---|---|---|---|
| 0 | u32 | `groundPage` | Page of the first elevation tile of the level; of the highest cells with flag bit 2 |
| 4 | u32 | `surfacePage` | The same for what stands on the ground; 0xffffffff for bare ground |
| 8 | u32 | `canopyPage` | The same for trees, which then do not block; 0xffffffff when they do |
| 12 | u32 | `meanPage` | With flag bit 2, page of the first tile of the elevation itself, for the ground under a cell |
| 16 | u32 | `cols` | Cells of the frame at the level, west to east |
| 20 | u32 | `rows` | The same, south to north |
| 24 | u32 | `cellMm` | Side of a cell at the level |
| 28 | u32 | `flags` | Bit 0 curvature, bit 1 limits, bit 2 highest cells |
| 32 | u32 | `obsCol` | Column of the observer on the frame |
| 36 | u32 | `obsRow` | Row of the observer |
| 40 | u32 | `eyeMm` | Eye of the observer above the ground |
| 44 | u32 | `radiusCells` | Radius, 1 to 2,048 cells |
| 48 | u32 | `innerRadiusCells` | Cells nearer than this are left out |
| 52 | i32 | `limLx` | Vector to the left limit, east; the view goes clockwise from left to right |
| 56 | i32 | `limLy` | The same, north |
| 60 | i32 | `limRx` | Vector to the right limit, east |
| 64 | i32 | `limRy` | The same, north |
| 68 | u32 | `winCol` | First column of the window, which holds the observer and at most the radius around it |
| 72 | u32 | `winRow` | First row of the window |
| 76 | u32 | `winCols` | Columns of the window |
| 80 | u32 | `winRows` | Rows of the window |
| 84 | u32 | `blk` | Offset of an `i32` for each cell of the window: height of what blocks |
| 88 | u32 | `obj` | Offset of a `u8` for each cell: what stands there; with flag bit 2 of an `i32`, the ground |
| 92 | u32 | `ranks` | Offset of a `u8` for each tile that the window touches: largest source rank |
| 96 | u32 | `out` | Offset of a `u32` for each cell: the texel |
| 100 | u32 | `sectorsPerOctant` | Parts into which each eighth of the circle is cut, 1 to 64 |
| 104 | u32 | `first` | First row of the window, or first sector, that the call does |
| 108 | u32 | `end` | The one after the last |
| 112 | u32 | `targetMm` | By sight lines: top of a target above the ground, for its class; 0xffffffff for none |
| 116 | u32 | `margins` | With a target, offset of 16 words: the margin of each source rank |
| 120 | u32 x 2 | `reserved` | Zero |

### ClassifyParams, 24 bytes

Parameters of the classes of a viewshed for a target of one height.

| Offset | Type | Field | Meaning |
|---|---|---|---|
| 0 | u32 | `texels` | Offset of the texels, a `u32` each |
| 4 | u32 | `count` | Texels, at most those of the largest window |
| 8 | u32 | `out` | Offset of a `u8` for each: its class |
| 12 | u32 | `result` | Offset of the `ClassifyResult` to write |
| 16 | u32 | `targetMm` | Top of the target above the ground |
| 20 | u32 | `margins` | Offset of 16 words: the margin of each source rank |

### ClassifyResult, 20 bytes

Cells of each class.

| Offset | Type | Field | Meaning |
|---|---|---|---|
| 0 | u32 | `seen` | Seen for certain |
| 4 | u32 | `marginal` | Seen or hidden by no more than the margin |
| 8 | u32 | `hidden` | Hidden for certain |
| 12 | u32 | `unknown` | A height on the way is not known |
| 16 | u32 | `notComputed` | Outside what was asked for |

### ExposureView, 20 bytes

One viewshed of a count: its texels and where they lie in the counted area.

| Offset | Type | Field | Meaning |
|---|---|---|---|
| 0 | u32 | `texels` | Offset of the texels, a `u32` each, row by row |
| 4 | u32 | `cols` | Texels in a row |
| 8 | u32 | `rows` | Rows of texels |
| 12 | i32 | `col` | Column of the area in which the first texel lies |
| 16 | i32 | `row` | Row of the area in which the first texel lies |

### ExposureParams, 36 bytes

Parameters of the count of the observers that see each cell of an area.

| Offset | Type | Field | Meaning |
|---|---|---|---|
| 0 | u32 | `views` | Offset of the `ExposureView` records |
| 4 | u32 | `viewCount` | How many there are, at most 64 |
| 8 | u32 | `out` | Offset of a `u32` for each cell of the area: how many see it, are uncertain, do not see it, do not know, a byte each from the lowest |
| 12 | u32 | `cols` | Cells in a row of the area |
| 16 | u32 | `rows` | Rows of the area |
| 20 | u32 | `first` | First row that this call counts |
| 24 | u32 | `end` | One beyond its last row |
| 28 | u32 | `targetMm` | Top of the target above the ground |
| 32 | u32 | `margins` | Offset of 16 words: the margin of each source rank |

### SlopeParams, 32 bytes

Parameters of the slope bands of one tile.

| Offset | Type | Field | Meaning |
|---|---|---|---|
| 0 | u32 | `groundPage` | Page of the first ground tile of the level |
| 4 | u32 | `cols` | Cells of the frame from west to east, at the level |
| 8 | u32 | `rows` | Cells of the frame from south to north |
| 12 | u32 | `cellMm` | Side of a cell |
| 16 | u32 | `tileCol` | Column of the tile |
| 20 | u32 | `tileRow` | Row of the tile |
| 24 | u32 | `dst` | Offset of the tile to write, a `u8` for each cell |
| 28 | u32 | `result` | Offset of the `SlopeResult` to write |

### SlopeResult, 12 bytes

What a tile of slope bands holds.

| Offset | Type | Field | Meaning |
|---|---|---|---|
| 0 | u32 | `least` | Smallest band; 255 when no cell has one |
| 4 | u32 | `most` | Largest band; 255 when no cell has one |
| 8 | u32 | `valid` | Cells that have a band |

### SampleParams, 36 bytes

Parameters of heights at points and along a line.

| Offset | Type | Field | Meaning |
|---|---|---|---|
| 0 | u32 | `points` | Offset of the points, two `i32` each: millimetres east and north of the corner of the frame. A profile has two, its ends |
| 4 | u32 | `count` | Points, or stations of the profile, 2 to 2,048 |
| 8 | u32 | `out` | Offset of the `SampleOut` records, one for each |
| 12 | u32 | `groundPage` | Page of the first ground tile of the level |
| 16 | u32 | `surfacePage` | The same for what stands there; 0xffffffff for none |
| 20 | u32 | `canopyPage` | The same for trees to look through |
| 24 | u32 | `cols` | Cells of the frame from west to east, at the level |
| 28 | u32 | `rows` | Cells of the frame from south to north |
| 32 | u32 | `cellMm` | Side of a cell |

### SampleOut, 12 bytes

The ground at a point and what stands there.

| Offset | Type | Field | Meaning |
|---|---|---|---|
| 0 | i32 | `groundMm` | Height of the ground; 0 when it is not known |
| 4 | i32 | `objectMm` | Height above it of what stands there; 0 when not known |
| 8 | u8 | `flags` | 1 the ground is not known, 2 what stands there is not |
| 9 | u8 | `rank` | Largest source rank of what was read |
| 10 | u16 | `reserved` | Zero |

## Numbers

| Name | Value | Meaning |
|---|---|---|
| `workerCapacity` | 8 | Worker blocks |
| `workerBlockBytes` | 2,097,152 | Bytes of a worker block |
| `stackBytes` | 262,144 | Private stack, at the start of the block, growing down |
| `canaryBytes` | 4,096 | Guard at the low end of the stack |
| `canaryByte` | 165 | What the guard is filled with |
| `contextAt` | 262,144 | Offset of the context inside a worker block |
| `scratchAt` | 266,240 | Offset of the scratch arena inside a worker block |
| `scratchBytes` | 1,830,912 | Bytes of the scratch arena, to the end of the block |
| `wasmPageBytes` | 65,536 | A page of WebAssembly memory and of the work heap |
| `poolBlockBytes` | 524,288 | A block of the tile pool |
| `jobParamsBytes` | 8,192 | Parameters of one job slot |
| `tilesPerPlane` | 16,384 | Entries of one plane in the page table and the columns |
| `storedPlanes` | 8 | Planes of stored tiles: layer kind times 2, plus 1 for max |
| `derivedKinds` | 48 | Kinds of derived tiles, one plane each |

## Counters

| Slot | Name |
|---|---|
| 0 | `sha256Blocks` |
| 1 | `stackProbeReads` |
| 2 | `checksumWords` |
| 8 | `losRays` |
| 9 | `losSteps` |
| 10 | `losEarlyExits` |
| 11 | `r2Samples` |
| 12 | `r2Cells` |
| 13 | `r2HorizonUpdates` |
| 14 | `r3Rays` |
| 15 | `r3Steps` |
| 16 | `divisions` |
| 17 | `windowCells` |
| 18 | `cursorTileSwitches` |
| 19 | `tilesDecoded` |
| 20 | `decodeBytesIn` |
| 21 | `decodeBytesOut` |
| 22 | `slopeCells` |
| 23 | `unknownRays` |
| 24 | `virtualTiles` |
| 25 | `pyramidCells` |
| 26 | `kernelCalls` |
| 27 | `exposureCells` |
