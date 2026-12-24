/**
 * The layout of the shared memory of the terrain kernels, version 2 (M2 plan 3.5): the one source of
 * every offset in it.
 *
 * @remarks
 * Owns: the regions of the fixed part, the parts of the control and table regions, their records, the
 * counter slots and the numbers both languages share.
 * Does not own: the sizes of the tile pool and of the work heap, which follow the memory class and stand
 * in the header (`packages/terrain/src/memory/create-memory.ts`); what the regions mean to the code
 * that uses them.
 * Runs in: Node, while the constants are generated. After a change run `pnpm tools layout:gen` and
 * commit `terrain-regions.generated.ts`, `crates/tk-core/src/layout_gen.rs` and
 * `docs/formats/memory-layout-v2.md`.
 *
 * INVARIANT: nothing here is written to a file, so a change needs no migration; a module built for
 * another layout is refused at attach by the hash.
 */
import type { LayoutSpec } from './define-layout.ts';

const KIB = 1024;
const MIB = 1024 * KIB;

/** Tiles of all levels of one pack that the tables hold. A frame of 20 km at 1 m has 2,139. */
const TILES = 16_384;
/** Stored planes: value and max of elevation, surface, canopy and land cover. */
const STORED_PLANES = 8;
/** Kinds of derived tiles, one plane each. */
const DERIVED_KINDS = 48;
const STORED_PAGES = STORED_PLANES * TILES;

export const TERRAIN_LAYOUT: LayoutSpec = {
  name: 'terrain',
  version: 2,
  magic: 0x304d_4b54, // "TKM0" as bytes
  regions: [
    {
      name: 'linker',
      bytes: MIB,
      writer: 'The linker',
      doc: 'Static data of the kernel module and the stack in use until a worker sets its own.',
    },
    {
      name: 'control',
      bytes: MIB,
      writer: 'By part',
      doc: 'Header, cancel epochs, job board, table of the work heap, job parameters.',
    },
    {
      name: 'workerBlocks',
      bytes: 16 * MIB,
      writer: 'Worker i, block i alone',
      doc: 'Eight blocks of 2 MiB: private stack, context, scratch.',
    },
    {
      name: 'tables',
      bytes: 10 * MIB,
      writer: 'By part',
      doc: 'Page table, columns of the tiles, block table.',
    },
    {
      name: 'sim',
      bytes: 4 * MIB,
      writer: 'The simulation worker',
      doc: 'Reserved for the regions of M7.',
    },
  ],
  parts: [
    {
      name: 'header',
      region: 'control',
      at: 0,
      of: 'Header',
      count: 1,
      writer: 'The creator, once; `attachCount`, `poolLock` and `wakeSeq` by workers, atomically',
      doc: 'Identity and sizes of this memory.',
    },
    {
      name: 'cancelEpochs',
      region: 'control',
      at: 0x40,
      of: 'i32',
      count: 32,
      writer: 'A submitter, atomically',
      doc: 'One counter per stream of jobs; a job with an older epoch is cancelled.',
    },
    {
      name: 'jobSlots',
      region: 'control',
      at: 0x1000,
      of: 'JobSlot',
      count: 64,
      writer: 'The scheduler while filling; then workers, atomically',
      doc: 'The job board.',
    },
    {
      name: 'heapExtents',
      region: 'control',
      at: 0x5000,
      of: 'HeapExtent',
      count: 256,
      writer: 'The thread of the scheduler alone',
      doc: 'The used extents of the work heap in ascending order; the first with `pages` 0 ends the list.',
    },
    {
      name: 'jobParams',
      region: 'control',
      at: 0x8_0000,
      of: 'u8',
      count: 64 * 8 * KIB,
      writer: 'The scheduler while filling the slot',
      doc: 'The parameters of job slot i, 8 KiB each.',
    },
    {
      name: 'pageTable',
      region: 'tables',
      at: 0,
      of: 'i32',
      count: (STORED_PLANES + DERIVED_KINDS) * TILES,
      writer: 'Workers, atomically',
      doc: 'The state of each page: stored planes first, then derived kinds, each with `tilesPerPlane` entries.',
    },
    {
      name: 'pageBase',
      region: 'tables',
      at: 0x38_0000,
      of: 'i32',
      count: STORED_PAGES,
      writer: 'The worker that opens a pack',
      doc: 'Column of the stored pages: base value of the tile.',
    },
    {
      name: 'pageMinQ',
      region: 'tables',
      at: 0x40_0000,
      of: 'u16',
      count: STORED_PAGES,
      writer: 'As `pageBase`',
      doc: 'Column: smallest stored value of a valid cell.',
    },
    {
      name: 'pageMaxQ',
      region: 'tables',
      at: 0x44_0000,
      of: 'u16',
      count: STORED_PAGES,
      writer: 'As `pageBase`',
      doc: 'Column: largest stored value of a valid cell.',
    },
    {
      name: 'pageCrc',
      region: 'tables',
      at: 0x48_0000,
      of: 'u32',
      count: STORED_PAGES,
      writer: 'As `pageBase`',
      doc: 'Column: CRC-32 of the decoded tile.',
    },
    {
      name: 'pageShift',
      region: 'tables',
      at: 0x50_0000,
      of: 'u8',
      count: STORED_PAGES,
      writer: 'As `pageBase`',
      doc: 'Column: shift of the quantisation.',
    },
    {
      name: 'pageFlags',
      region: 'tables',
      at: 0x52_0000,
      of: 'u8',
      count: STORED_PAGES,
      writer: 'As `pageBase`',
      doc: 'Column: flags of the tile, as in the file.',
    },
    {
      name: 'pageSourceRank',
      region: 'tables',
      at: 0x54_0000,
      of: 'u8',
      count: STORED_PAGES,
      writer: 'As `pageBase`',
      doc: 'Column: place of the source by vertical error, 0 the smallest; 15 not stated.',
    },
    {
      name: 'pageCodec',
      region: 'tables',
      at: 0x56_0000,
      of: 'u8',
      count: STORED_PAGES,
      writer: 'As `pageBase`',
      doc: 'Column: predictor and compressor, as in the file.',
    },
    {
      name: 'derivedStamp',
      region: 'tables',
      at: 0x58_0000,
      of: 'u32',
      count: DERIVED_KINDS * TILES,
      writer: 'The worker that builds the tile',
      doc: 'Column of the derived pages: hash of what the tile was built from.',
    },
    {
      name: 'blockTable',
      region: 'tables',
      at: 0x88_0000,
      of: 'BlockEntry',
      count: 4096,
      writer: 'Owners under `poolLock`; pins atomically',
      doc: 'Who owns each block of the tile pool.',
    },
    {
      name: 'blockReferenced',
      region: 'tables',
      at: 0x89_0000,
      of: 'u8',
      count: 4096,
      writer: 'Workers',
      doc: 'Column of the blocks: used since the hand of the eviction clock last passed.',
    },
  ],
  records: [
    {
      name: 'Header',
      bytes: 64,
      doc: 'The control header.',
      fields: [
        { name: 'magic', type: 'u32', doc: '"TKM0"' },
        { name: 'layoutVersion', type: 'u32', doc: 'Version of this layout' },
        { name: 'layoutHash', type: 'u32', doc: 'Hash of this layout' },
        { name: 'abiVersion', type: 'u32', doc: 'Version of the export list of the module' },
        { name: 'workerCapacity', type: 'u32', doc: 'Worker blocks' },
        { name: 'workerBlockBytes', type: 'u32', doc: 'Bytes of one worker block' },
        { name: 'workerBlocksOffset', type: 'u32', doc: 'Offset of block 0' },
        { name: 'memoryPages', type: 'u32', doc: 'Pages of 64 KiB in the whole memory' },
        { name: 'tilePoolOffset', type: 'u32', doc: 'Offset of the tile pool' },
        { name: 'tilePoolBlocks', type: 'u32', doc: 'Blocks of 512 KiB in the tile pool' },
        { name: 'workHeapOffset', type: 'u32', doc: 'Offset of the work heap' },
        { name: 'workHeapPages', type: 'u32', doc: 'Pages of 64 KiB in the work heap' },
        {
          name: 'attachCount',
          type: 'i32',
          doc: 'Workers attached so far; the old value is the index',
        },
        { name: 'poolLock', type: 'i32', doc: '0 free, 1 held; workers only' },
        {
          name: 'wakeSeq',
          type: 'i32',
          doc: 'Workers wait on it; a submitter adds 1 and notifies',
        },
        { name: 'kernelSet', type: 'u32', doc: '0 WebAssembly, 1 TypeScript' },
      ],
    },
    {
      name: 'WorkerContext',
      bytes: 4 * KIB,
      doc: 'The context block of a worker, the first argument of its kernel calls.',
      fields: [
        { name: 'scratchBase', type: 'u32', doc: 'Offset of the scratch arena' },
        { name: 'scratchBytes', type: 'u32', doc: 'Bytes of the scratch arena' },
        { name: 'lastError', type: 'u32', doc: 'Status of the last call' },
        { name: 'workerIndex', type: 'u32', doc: 'Index of the worker' },
        { name: 'scratchHighWater', type: 'u32', doc: 'Most scratch bytes in use by any call' },
        { name: 'counters', type: 'u32', count: 48, doc: 'Operation counters, by slot' },
        { name: 'reserved', type: 'u32', count: 971, doc: 'Zero' },
      ],
    },
    {
      name: 'JobSlot',
      bytes: 256,
      doc: 'One job of the board.',
      fields: [
        {
          name: 'state',
          type: 'i32',
          doc: '0 free, 1 filling, 2 ready, 3 running, 4 done, 5 cancelled, 6 failed',
        },
        { name: 'jobId', type: 'u32', doc: 'Number of the job' },
        { name: 'kind', type: 'u8', doc: 'What the job computes' },
        { name: 'priority', type: 'u8', doc: 'Class of urgency' },
        { name: 'stream', type: 'u8', doc: 'Index of its cancel epoch' },
        { name: 'flags', type: 'u8', doc: 'Flags of the kind' },
        { name: 'epoch', type: 'i32', doc: 'Epoch of the stream at submission' },
        { name: 'seq', type: 'u32', doc: 'Order of submission' },
        { name: 'paramsOffset', type: 'u32', doc: 'Offset of the parameters' },
        { name: 'phaseCount', type: 'u32', doc: 'Phases, 1 to 4' },
        { name: 'chunkCount', type: 'u32', count: 4, doc: 'Chunks of each phase' },
        { name: 'phase', type: 'i32', doc: 'The phase that runs' },
        { name: 'nextChunk', type: 'i32', doc: 'The next chunk to claim' },
        { name: 'doneChunks', type: 'i32', doc: 'Chunks of the phase that are done' },
        { name: 'status', type: 'u32', doc: 'Status of the kernel that failed first' },
        {
          name: 'doneMask',
          type: 'i32',
          count: 4,
          doc: 'One bit per done chunk of the last phase',
        },
        { name: 'reserved', type: 'u32', count: 45, doc: 'Zero' },
      ],
    },
    {
      name: 'HeapExtent',
      bytes: 16,
      doc: 'A used extent of the work heap.',
      fields: [
        { name: 'page', type: 'u32', doc: 'First page, counted from the start of the heap' },
        { name: 'pages', type: 'u32', doc: 'Pages; 0 ends the list' },
        { name: 'owner', type: 'u32', doc: 'Number of the consumer that holds it' },
        { name: 'reserved', type: 'u32', doc: 'Zero' },
      ],
    },
    {
      name: 'BlockEntry',
      bytes: 16,
      doc: 'A block of the tile pool: one tile of 16 bits or two of 8 bits.',
      fields: [
        { name: 'ownerA', type: 'i32', doc: 'Page index + 1 of the tile in the first half, or 0' },
        { name: 'ownerB', type: 'i32', doc: 'The same for the second half' },
        { name: 'pinsA', type: 'i32', doc: 'Pins on the first half' },
        { name: 'pinsB', type: 'i32', doc: 'Pins on the second half' },
      ],
    },
    {
      name: 'TileCodecParams',
      bytes: 40,
      doc: 'Parameters of the decoding and of the filtering of one tile.',
      fields: [
        { name: 'src', type: 'u32', doc: 'Offset of the payload; of the tile when filtering' },
        { name: 'srcBytes', type: 'u32', doc: 'Bytes at `src`' },
        {
          name: 'dst',
          type: 'u32',
          doc: 'Offset of the tile; of the filtered bytes when filtering',
        },
        { name: 'dstBytes', type: 'u32', doc: 'Bytes at `dst`, a whole number of rows' },
        {
          name: 'staging',
          type: 'u32',
          doc: 'Offset of `dstBytes` bytes of scratch, used by predictor 2 when decoding',
        },
        { name: 'cols', type: 'u32', doc: 'Cells of a row' },
        { name: 'cellBytes', type: 'u32', doc: '2 or 1' },
        { name: 'codec', type: 'u32', doc: 'As in the file: predictor + 16 x compressor' },
        { name: 'checkCrc', type: 'u32', doc: '1 to compare the decoded bytes with `crc`' },
        { name: 'crc', type: 'u32', doc: 'Expected CRC-32 of the decoded bytes' },
      ],
    },
  ],
  counters: {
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
  },
  numbers: {
    workerCapacity: { value: 8, doc: 'Worker blocks' },
    workerBlockBytes: { value: 2 * MIB, doc: 'Bytes of a worker block' },
    stackBytes: { value: 256 * KIB, doc: 'Private stack, at the start of the block, growing down' },
    canaryBytes: { value: 4 * KIB, doc: 'Guard at the low end of the stack' },
    canaryByte: { value: 0xa5, doc: 'What the guard is filled with' },
    contextAt: { value: 0x4_0000, doc: 'Offset of the context inside a worker block' },
    scratchAt: { value: 0x4_1000, doc: 'Offset of the scratch arena inside a worker block' },
    scratchBytes: { value: 0x1b_f000, doc: 'Bytes of the scratch arena, to the end of the block' },
    wasmPageBytes: { value: 64 * KIB, doc: 'A page of WebAssembly memory and of the work heap' },
    poolBlockBytes: { value: 512 * KIB, doc: 'A block of the tile pool' },
    jobParamsBytes: { value: 8 * KIB, doc: 'Parameters of one job slot' },
    tilesPerPlane: { value: TILES, doc: 'Entries of one plane in the page table and the columns' },
    storedPlanes: {
      value: STORED_PLANES,
      doc: 'Planes of stored tiles: layer kind times 2, plus 1 for max',
    },
    derivedKinds: { value: DERIVED_KINDS, doc: 'Kinds of derived tiles, one plane each' },
  },
};
