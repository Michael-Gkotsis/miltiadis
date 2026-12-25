<!-- GENERATED: by `pnpm tools api-report` (packages/tools/src/docs/api-report.ts) from the built declarations. Do not edit. -->

# API report: `@miltiadis/terrain`

Every name that `@miltiadis/terrain` exports, with its declaration (STD-CMT-18). A change here is a change of the public interface.

## `@miltiadis/terrain`

```ts
export declare const ABOVE_GROUND_MAX = 254;
export type BlockMode = 'bare' | 'surface' | 'structures';
export interface ByteSource {
    read(file: string, offset: number, dst: Uint8Array): Promise<Result<void, TerrainError>>;
}
export interface CellFacts {
    readonly minQ: number;
    readonly maxQ: number;
    readonly hasNoData: boolean;
}
export interface Chunk {
    readonly job: JobView;
    readonly phase: number;
    readonly chunk: number;
    readonly count: number;
    readonly isLastPhase: boolean;
    readonly isBackground: boolean;
}
export interface ClassCounts {
    readonly seen: number;
    readonly marginal: number;
    readonly probablyHidden: number;
    readonly hidden: number;
    readonly unknown: number;
}
export declare const DERIVED_KIND: {
    readonly slope: number;
};
export interface ExposureLayer extends Pick<ViewshedLayer, 'level' | 'cellMm' | 'originCol' | 'originRow' | 'cols' | 'rows' | 'release'> {
    readonly offset: number;
    readonly counts: readonly number[];
    readonly byView: readonly ClassCounts[];
}
export interface ExposureRequest extends Pick<ViewshedRequest, 'blockMode' | 'isCurved' | 'targetHeightMm'> {
    readonly views: readonly ExposureView[];
    readonly steps: readonly number[];
}
export type ExposureView = Pick<ViewshedRequest, 'observer' | 'observerHeightMm' | 'radiusMm' | 'limits'>;
export declare const GRID_ENTRY_BYTES = 32;
export declare const GRID_HEADER_BYTES = 160;
export declare const GRID_VERSION = 1;
export declare class GridContentHash {
    #private;
    constructor(hasher: Hasher, header: Uint8Array);
    add(tile: HashedTile, content: Uint8Array | number): void;
    digest(): string;
}
export interface GridFileRef {
    readonly file: string;
    readonly bytes: number;
    readonly nativeLevel: number;
    readonly firstSource?: number;
    readonly patch?: Omit<PatchArea, 'level'>;
}
export interface GridFileSpec {
    readonly layer: GridLayer['key'];
    readonly frame: GridFrame;
    readonly planes: readonly (keyof typeof PLANE)[];
    readonly tileCount: number;
}
export interface GridHeader {
    readonly layer: GridLayer['key'];
    readonly cellBytes: 1 | 2;
    readonly noData: number;
    readonly planeMask: number;
    readonly frame: GridFrame;
    readonly frameHash: string;
    readonly tileCount: number;
    readonly dataOffset: number;
    readonly dataBytes: number;
    readonly contentHash: string;
}
export interface GridIndex {
    readonly keys: Uint32Array;
    readonly flags: Uint8Array;
    readonly codecs: Uint8Array;
    readonly shifts: Uint8Array;
    readonly sourceIxs: Uint8Array;
    readonly payloadOffsets: Float64Array;
    readonly payloadBytes: Uint32Array;
    readonly bases: Int32Array;
    readonly minQs: Uint16Array;
    readonly maxQs: Uint16Array;
    readonly crcs: Uint32Array;
}
export interface GridPoint {
    readonly xMm: number;
    readonly yMm: number;
}
export interface GridTile {
    readonly key: number;
    readonly flags: number;
    readonly shift: number;
    readonly sourceIx: number;
    readonly base: number;
    readonly cells: TileCells;
}
export interface GridWriter {
    readonly headBytes: number;
    add(tile: GridTile, packed: PackedCells | null): Uint8Array;
    finish(): {
        readonly head: Uint8Array;
        readonly contentHash: string;
        readonly fileBytes: number;
    };
}
export declare const HEIGHT_MAX_CM = 900000;
export declare const HEIGHT_MIN_CM = -100000;
export interface HashedTile {
    readonly key: number;
    readonly flags: number;
    readonly shift: number;
    readonly sourceIx: number;
    readonly base: number;
}
export interface HeightSamples {
    readonly level: number;
    readonly cellMm: number;
    readonly groundMm: readonly (number | null)[];
    readonly objectMm: readonly (number | null)[];
}
export declare const JOB_CLASS: {
    readonly interactive: 0;
    readonly simulation: 1;
    readonly background: 2;
};
export declare class JobBoard {
    #private;
    constructor(memory: WasmMemory);
    post(spec: JobSpec): JobRef | undefined;
    claim(): Chunk | undefined;
    complete({ job, phase, chunk, count, isLastPhase, isBackground }: Chunk, status: number): boolean;
    close({ slot, use }: JobRef): void;
    sweep(): JobView | undefined;
    finish({ slot }: JobRef): void;
    outcome({ slot }: JobRef): JobOutcome | undefined;
    isSuperseded({ slot }: JobRef): boolean;
    progress({ slot }: JobRef): {
        phase: number;
        done: number;
        count: number;
        mask: Int32Array;
    };
    free({ slot }: JobRef): void;
    cancelStream(stream: number): void;
    setWorkers(count: number): void;
    mayWork(worker: number): boolean;
    stop(): void;
    isStopped(): boolean;
    wakeAll(): void;
    get wakeWord(): {
        readonly words: Int32Array;
        readonly index: number;
    };
    stateWord({ slot }: JobRef): {
        readonly words: Int32Array;
        readonly index: number;
    };
}
export interface JobHandle {
    readonly outcome: Promise<JobOutcome>;
    progress(): JobProgress | undefined;
    cancel(): void;
}
export interface JobHandler {
    run(chunk: Chunk): number | Promise<number>;
    release?(job: JobView): void;
}
export interface JobOutcome {
    readonly state: 'done' | 'cancelled' | 'failed';
    readonly status: number;
}
export type JobProgress = ReturnType<JobBoard['progress']>;
export interface JobRef {
    readonly slot: number;
    readonly use: number;
    readonly jobId: number;
}
export interface JobSpec {
    readonly kind: number;
    readonly class: keyof typeof JOB_CLASS;
    readonly stream: number;
    readonly flags?: number;
    readonly chunks: readonly number[];
    readonly writeParams?: (offset: number) => void;
}
export interface JobView extends JobRef {
    readonly kind: number;
    readonly flags: number;
    readonly paramsOffset: number;
}
export declare const LAYER_KINDS: readonly {
    readonly key: GridLayer['key'];
    readonly cellBytes: 1 | 2;
    readonly valueUnitUm: number;
    readonly noData: number;
}[];
export interface LosRequest {
    readonly a: GridPoint;
    readonly b: GridPoint;
    readonly observerHeightMm: number;
    readonly targetHeightMm: number;
    readonly blockMode: BlockMode;
    readonly isCurved: boolean;
    readonly isBothWays?: boolean;
    readonly hasProfile?: boolean;
}
export interface LosResult {
    readonly level: number;
    readonly cellMm: number;
    readonly from: GridPoint;
    readonly to: GridPoint;
    readonly lengthMm: number;
    readonly dropMm: number;
    readonly fromA: SightAnswer;
    readonly fromB: SightAnswer | null;
    readonly profile: SightProfile | null;
}
export declare const NO_ABOVE_GROUND = 255;
export declare const NO_HEIGHT_CM = -2147483648;
export declare const NO_STREAM = 0;
export interface OpenGrid {
    readonly files: readonly OpenGridFile[];
    readonly patches: readonly PatchArea[];
    readonly nativeLevels: readonly number[];
}
export interface OpenGridFile {
    readonly file: string;
    readonly header: GridHeader;
    readonly index: GridIndex;
    readonly sourceRanks: readonly number[];
}
export declare const PAGE: {
    readonly absent: 0;
    readonly loading: 1;
    readonly failed: 2;
    readonly constant: 1073741824;
    readonly evicting: 1610612736;
    readonly resident: -2147483648;
};
export declare const PAYLOAD_EXCESS_BYTES = 1024;
export declare const PLANE: {
    readonly value: 0;
    readonly max: 1;
};
export interface PackDescriptor {
    readonly frame: GridFrame;
    readonly files: readonly GridFileRef[];
    readonly errorsMm: readonly (number | null)[];
    readonly hasEstimates?: boolean;
}
export interface PackedCells {
    readonly predictor: number;
    readonly deflated: Uint8Array;
}
export declare class PageMap {
    #private;
    readonly frame: GridFrame;
    constructor(frame: GridFrame, nativeLevels: readonly number[]);
    nativeLevel(kind: number): number;
    derivedTile(kind: number, level: number, col: number, row: number): TileAddress;
    tile(kind: number, plane: number, level: number, col: number, row: number): TileAddress;
}
export interface PatchArea {
    readonly col0: number;
    readonly row0: number;
    readonly cols: number;
    readonly rows: number;
    readonly level: number;
}
export interface ProfileRequest {
    readonly a: GridPoint;
    readonly b: GridPoint;
}
export interface ProfileResult extends HeightSamples {
    readonly lengthMm: number;
}
export interface RequestOptions {
    readonly class?: keyof typeof JOB_CLASS;
    readonly stream?: number;
}
export declare const STATUS_NO_HANDLER = 2147483646;
export declare const STATUS_THREW = 2147483647;
export interface SampleOptions extends RequestOptions {
    readonly hasWoods?: boolean;
}
export declare class Scheduler {
    #private;
    constructor(board: JobBoard);
    submit(spec: JobSpec): JobHandle;
    cancelStream(stream: number): void;
    get waiting(): number;
    setConcurrency(workers: number): void;
    cancelAll(): Promise<void>;
    close(): Promise<void>;
}
export interface SharedTables {
    readonly memory: WasmMemory;
    readonly pageWords: Int32Array;
    readonly base: Int32Array;
    readonly minQ: Uint16Array;
    readonly maxQ: Uint16Array;
    readonly crc: Uint32Array;
    readonly shift: Uint8Array;
    readonly flags: Uint8Array;
    readonly sourceRank: Uint8Array;
    readonly codec: Uint8Array;
    readonly derivedStamp: Uint32Array;
    readonly blocks: Int32Array;
    readonly referenced: Uint8Array;
    readonly lock: Int32Array;
    readonly poolOffset: number;
    readonly poolBlocks: number;
}
export interface SightAnswer {
    readonly class: SightClass;
    readonly minClearMm: number;
    readonly requiredMm: number;
    readonly critDistMm: number;
    readonly firstBlockDistMm: number | null;
    readonly marginMm: number | null;
    readonly overGround: Omit<SightAnswer, 'overGround'> | null;
}
export type SightClass = 'visible' | 'marginal-visible' | 'marginal-hidden' | 'probably-hidden' | 'hidden' | 'unknown';
export interface SightProfile {
    readonly blockMm: Int32Array;
    readonly groundMm: Int32Array | null;
    readonly lineMm: Int32Array;
}
export interface SightsRequest extends Pick<LosRequest, 'observerHeightMm' | 'targetHeightMm' | 'blockMode' | 'isCurved'> {
    readonly observer: GridPoint;
    readonly targets: readonly GridPoint[];
}
export interface SightsResult {
    readonly level: number;
    readonly cellMm: number;
    readonly classes: readonly SightClass[];
}
export interface SlopeTileRef {
    readonly level: number;
    readonly col: number;
    readonly row: number;
}
export declare const TERRAIN_MODEL_VERSION = 1;
export declare const TILE_FLAG: {
    readonly constant: 1;
    readonly hasNoData: 2;
    readonly mixedSources: 4;
    readonly filledFromBase: 8;
};
export interface TerrainDeps {
    readonly memory: WasmMemory;
    readonly pool: TerrainPool;
    readonly bytes: ByteSource;
}
export interface TerrainError {
    readonly code: 'terrain.read' | 'terrain.corrupt' | 'terrain.tile-missing' | 'terrain.pool-full' | 'terrain.grid' | 'terrain.no-grid' | 'terrain.heap-full' | 'terrain.outside' | 'terrain.request' | 'terrain.kernel' | 'terrain.cancelled';
}
export interface TerrainPool {
    readonly workers: number;
    open(pack: PackDescriptor): Promise<Result<void, TerrainError>>;
    close(): Promise<void>;
}
export interface TerrainService {
    readonly memory: WasmMemory;
    openPack(pack: PackDescriptor): Promise<Result<void, TerrainError>>;
    readonly map: PageMap | undefined;
    lineOfSight(request: LosRequest, options?: RequestOptions): Promise<Result<LosResult, TerrainError>>;
    sightsFrom(request: SightsRequest, options?: RequestOptions): Promise<Result<SightsResult, TerrainError>>;
    profile(request: ProfileRequest, options?: SampleOptions): Promise<Result<ProfileResult, TerrainError>>;
    heightsAt(points: readonly GridPoint[], options?: SampleOptions): Promise<Result<HeightSamples, TerrainError>>;
    viewshed(request: ViewshedRequest, onLayer: (layer: ViewshedLayer) => void, options?: RequestOptions): ViewshedRun;
    exposure(request: ExposureRequest, options?: RequestOptions): Promise<Result<ExposureLayer, TerrainError>>;
    slopeTiles(tiles: readonly SlopeTileRef[], options?: RequestOptions): Promise<Result<Uint8Array[], TerrainError>>;
    coverTiles(tiles: readonly SlopeTileRef[], options?: RequestOptions): Promise<Result<Uint8Array[], TerrainError>>;
    cancelStream(stream: number): void;
    setConcurrency(workers: number): void;
    ledger(): readonly LedgerEntry[];
    counters(): Readonly<Record<keyof typeof COUNTERS, number>>;
    waiting(): number;
    dispose(): Promise<void>;
}
export interface TerrainWorker {
    open(pack: PackDescriptor, isFirst: boolean): Promise<Result<void, TerrainError>>;
    run(options?: Pick<WorkerOptions, 'onError' | 'pause'>): Promise<void>;
}
export interface TileAddress {
    readonly kind: number;
    readonly plane: number;
    readonly level: number;
    readonly col: number;
    readonly row: number;
    readonly page: number;
}
export declare class TileCache implements TilePins {
    #private;
    readonly map: PageMap;
    readonly tables: SharedTables;
    constructor(tables: SharedTables, map: PageMap, pool: TilePool, sources: (pins: TilePins) => readonly TileSource[]);
    pin(tile: TileAddress): Promise<Result<number, TerrainError>>;
    unpin(word: number): void;
    slotOf(word: number): number;
}
export interface TileColumns {
    readonly base: number;
    readonly minQ: number;
    readonly maxQ: number;
    readonly crc: number;
    readonly shift: number;
    readonly flags: number;
    readonly sourceRank: number;
    readonly codec: number;
}
export type TileLoad = 'loaded' | 'absent' | {
    readonly constant: number;
};
export interface TilePins {
    pin(tile: TileAddress): Promise<Result<number, TerrainError>>;
    unpin(word: number): void;
}
export declare class TilePool {
    #private;
    constructor(tables: SharedTables, workerIndex: number);
    allocate(page: number, cellBytes: 1 | 2): number;
    release(half: number, cellBytes: 1 | 2): void;
}
export interface TileSource {
    load(tile: TileAddress, slot: number): Promise<Result<TileLoad, TerrainError>>;
}
export interface ViewBand {
    readonly level: number;
    readonly radiusCells: number;
    readonly innerRadiusCells: number;
    readonly isHighest: boolean;
}
export interface ViewshedLayer {
    readonly key: string;
    readonly isPreview: boolean;
    readonly band: number;
    readonly level: number;
    readonly cellMm: number;
    readonly originCol: number;
    readonly originRow: number;
    readonly cols: number;
    readonly rows: number;
    readonly offset: number;
    readonly overGroundOffset: number | null;
    readonly counts: ClassCounts;
    readonly isCached: boolean;
    readonly release: () => void;
}
export interface ViewshedRequest {
    readonly observer: GridPoint;
    readonly observerHeightMm: number;
    readonly radiusMm: number;
    readonly blockMode: BlockMode;
    readonly isCurved: boolean;
    readonly targetHeightMm: number;
    readonly limits?: {
        readonly left: GridBearing;
        readonly right: GridBearing;
    };
    readonly method?: 'rays' | 'exact';
    readonly isPreviewOnly?: boolean;
}
export interface ViewshedRun {
    readonly done: Promise<Result<void, TerrainError>>;
    progress(): {
        readonly done: number;
        readonly count: number;
    } | undefined;
    cancel(): void;
}
export interface WorkerOptions {
    readonly worker: number;
    readonly handlers: ReadonlyMap<number, JobHandler>;
    readonly onError?: (error: unknown, job: JobView) => void;
    readonly pause?: () => Promise<void>;
}
export declare const aboveGroundOf: (metres: number) => number;
export declare function cellFacts(cells: TileCells, noData: number): CellFacts;
export declare function createGridWriter(spec: GridFileSpec, hasher: Hasher): GridWriter;
export declare function createInlinePool(kernels: readonly WorkerKernels[], bytes: ByteSource): TerrainPool;
export declare function createTerrainService({ memory, pool, bytes }: TerrainDeps): TerrainService;
export declare function createTerrainWorker(kernels: WorkerKernels, bytes: ByteSource, worker: number): TerrainWorker;
export declare const halfOffset: (tables: SharedTables, half: number) => number;
export declare const heightCmOf: (metres: number) => number;
export declare function heightTile(heights: Int32Array): ChildTile;
export declare function marginsOf(errorsMm: PackDescriptor['errorsMm']): number[];
export declare function openTileCache(kernels: WorkerKernels, grid: OpenGrid, bytes: ByteSource): TileCache;
export declare function packDescriptorOf({ analysisGrid, sources }: Pick<PackManifest, 'analysisGrid' | 'sources'>, patches?: readonly TerrainPatch[]): PackDescriptor | undefined;
export declare function parseGridHeader(bytes: Uint8Array, fileBytes: number): Result<GridHeader, DataError>;
export declare function parseGridIndex(header: GridHeader, bytes: Uint8Array): Result<GridIndex, DataError>;
export declare const payloadOf: (word: number) => number;
export declare function pinResident(tables: SharedTables, page: number): number;
export declare function poolUse(tables: SharedTables): {
    usedBytes: number;
    pinnedBytes: number;
};
export declare function previewBands(level: number, radiusCells: number, lastLevel: number): ViewBand[];
export declare function resetPages(tables: SharedTables): boolean;
export declare function runWorker(board: JobBoard, options: WorkerOptions): Promise<void>;
export declare function sharedTables(memory: WasmMemory): SharedTables;
export declare const tileBytesOf: (cellBytes: number) => number;
export declare const tileKey: (plane: number, level: number, index: number) => number;
export declare const tileOfKey: (key: number) => {
    plane: number;
    level: number;
    index: number;
};
export declare function unpin(tables: SharedTables, word: number): void;
export declare function viewBands(level: number, radiusCells: number, lastLevel: number): ViewBand[];
```

## `@miltiadis/terrain/kernels`

```ts
export declare const ABI_VERSION = 3;
export interface AttachOptions {
    readonly module?: WasmModule;
    readonly onFault?: (fault: KernelFault) => void;
    readonly captures?: boolean;
    readonly moduleSha256?: Uint8Array;
}
export declare const COMPRESSOR: {
    readonly stored: 0;
    readonly deflate: 1;
};
export interface CapturedRegion extends Region {
    readonly data: Uint8Array;
}
export interface ChildTile {
    readonly cells: TileCells;
    readonly base: number;
    readonly shift: number;
}
export interface HeapLease {
    readonly offset: number;
    readonly bytes: number;
}
export declare const KERNELS: {
    readonly tileDecode: 'tk_tile_decode';
    readonly tileFilter: 'tk_tile_filter';
    readonly pyramidReduce: 'tk_pyramid_reduce';
    readonly tileUpsample: 'tk_tile_upsample';
    readonly losBatch: 'tk_los_batch';
    readonly losProfile: 'tk_los_profile';
    readonly windowBuild: 'tk_window_build';
    readonly viewshedR2: 'tk_viewshed_r2_sector';
    readonly viewshedR3: 'tk_viewshed_r3_rows';
    readonly classify: 'tk_classify_clearance';
    readonly slope: 'tk_slope_band_tile';
    readonly profile: 'tk_profile';
    readonly samplePoints: 'tk_sample_points';
    readonly exposure: 'tk_exposure_accumulate';
};
export type KernelAttachError = {
    readonly code: 'kernel.attach.layout-mismatch';
    readonly field: 'magic' | 'layoutVersion' | 'layoutHash' | 'abiVersion';
} | {
    readonly code: 'kernel.attach.no-slot';
} | {
    readonly code: 'kernel.attach.heap-base';
} | {
    readonly code: 'kernel.attach.instantiate';
};
export interface KernelCapture {
    readonly kernel: KernelName;
    readonly moduleSha256: Uint8Array;
    readonly params: number;
    readonly inputs: readonly CapturedRegion[];
    readonly outputs: readonly CapturedRegion[];
}
export interface KernelExports {
    abi_version(): number;
    layout_hash(): number;
    sk_sha256_compress(ctx: number, state: number, data: number, nBlocks: number): number;
    tk_checksum_u16(ctx: number, data: number, nWords: number): number;
    tk_stack_probe(ctx: number, depth: number, seed: number): number;
    tk_tile_decode(ctx: number, params: number): number;
    tk_tile_filter(ctx: number, params: number): number;
    tk_crc32(ctx: number, offset: number, length: number): number;
    tk_pyramid_reduce(ctx: number, params: number): number;
    tk_tile_upsample(ctx: number, params: number): number;
    tk_los_batch(ctx: number, params: number): number;
    tk_los_profile(ctx: number, params: number): number;
    tk_window_build(ctx: number, params: number): number;
    tk_viewshed_r2_sector(ctx: number, params: number): number;
    tk_viewshed_r3_rows(ctx: number, params: number): number;
    tk_classify_clearance(ctx: number, params: number): number;
    tk_slope_band_tile(ctx: number, params: number): number;
    tk_profile(ctx: number, params: number): number;
    tk_sample_points(ctx: number, params: number): number;
    tk_exposure_accumulate(ctx: number, params: number): number;
    readonly __stack_pointer: {
        value: number;
    };
    readonly __heap_base: {
        readonly value: number;
    };
}
export type KernelFault = {
    readonly code: 'kernel.attach';
    readonly error: KernelAttachError;
} | {
    readonly code: 'kernel.selftest';
    readonly step: SelfTestResult['failedStep'];
} | {
    readonly code: 'kernel.trap';
    readonly kernel: KernelName;
    readonly isSwitched: boolean;
    readonly capture: KernelCapture | undefined;
};
export interface KernelInstance extends WorkerBlock {
    readonly exports: KernelExports;
}
export type KernelName = keyof typeof KERNELS;
export type KernelSet = Readonly<Record<KernelName, (ctx: number, params: number) => number>> & {
    readonly id: 'wasm' | 'ts';
    readonly abiVersion: number;
};
export declare const LOS_CALL: {
    readonly curved: 1;
    readonly stopsEarly: 2;
};
export declare const LOS_FLAG: {
    readonly visible: 1;
    readonly marginal: 2;
    readonly unknown: 4;
    readonly stopped: 8;
    readonly errorNotStated: 16;
};
export interface LedgerEntry {
    readonly id: string;
    readonly usedBytes: number;
    readonly limitBytes: number;
}
export interface LosPair {
    readonly ax: number;
    readonly ay: number;
    readonly bx: number;
    readonly by: number;
    readonly eyeAMm: number;
    readonly tgtBMm: number;
    readonly eyeBMm: number;
    readonly tgtAMm: number;
}
export interface LosRules {
    readonly cellMm: number;
    readonly isCurved: boolean;
    readonly stopsEarly: boolean;
    readonly margins: ArrayLike<number>;
}
export declare const MAX_LOS_PAIRS = 16384;
export declare const MEMORY_CLASSES: Readonly<Record<MemoryClass, MemorySizes>>;
export type MemoryClass = 'small' | 'target' | 'large';
export interface MemoryError {
    readonly code: 'memory.reserve';
}
export interface MemoryFacts {
    readonly totalBytes: number;
    readonly maxSharedPages: number | null;
    readonly isReservationCharged: boolean;
}
export interface MemoryLedger {
    register(id: string, read: () => Omit<LedgerEntry, 'id'>): () => void;
    report(): readonly LedgerEntry[];
}
export interface MemorySizes {
    readonly poolBlocks: number;
    readonly heapPages: number;
}
export declare const NO_HEIGHT = -2147483648;
export declare const NO_PAGE = 4294967295;
export declare const PREDICTOR: {
    readonly none: 0;
    readonly gradient: 1;
    readonly gradientSplit: 2;
};
export declare const PYRAMID_RULE: {
    readonly mean: 0;
    readonly max: 1;
};
export interface ReducedTile {
    readonly base: number;
    readonly shift: number;
    readonly minQ: number;
    readonly maxQ: number;
    readonly valid: number;
}
export interface ReplayResult {
    readonly status: number;
    readonly isEqual: boolean;
}
export interface ResponseLike {
    arrayBuffer(): Promise<ArrayBuffer>;
}
export declare const STATUS: {
    readonly ok: 0;
    readonly range: 1;
    readonly misaligned: 2;
    readonly countAboveLimit: 3;
    readonly badParams: 4;
    readonly corrupt: 5;
};
export interface SelfTestResult {
    readonly ok: boolean;
    readonly failedStep: 'checksum' | 'sha256' | 'tiles' | 'stack' | 'canary' | null;
    readonly ms: number;
}
export interface Sight {
    readonly minClearMm: number;
    readonly requiredMm: number;
    readonly critStep: number;
    readonly firstBlockStep: number;
    readonly steepStep: number;
    readonly flags: number;
    readonly rank: number;
    readonly steps: number;
}
export interface StackStressJob {
    readonly rounds: number;
    readonly depth: number;
    readonly seed: number;
    readonly sharedStackPointer?: number;
}
export interface StackStressResult {
    readonly mismatches: number;
    readonly canaryIntact: boolean;
    readonly statusOk: boolean;
    readonly trapped: boolean;
}
export type TileCells = Uint16Array | Uint8Array;
export interface UpsamplePlace {
    readonly cols: number;
    readonly steps: number;
    readonly col0: number;
    readonly row0: number;
    readonly lastCol: number;
    readonly lastRow: number;
}
export type UpsampleSource = ChildTile | {
    readonly constant: number;
} | null;
export interface WasmMemory {
    readonly buffer: ArrayBufferLike;
}
export type WasmModule = object;
export interface WorkHeap {
    allocate(bytes: number, owner: number): HeapLease | undefined;
    release(lease: HeapLease): void;
    usage(): {
        readonly usedBytes: number;
        readonly totalBytes: number;
    };
}
export interface WorkerBlock {
    readonly workerIndex: number;
    readonly ctx: number;
    readonly counters: Uint32Array;
    readonly memory: WasmMemory;
}
export interface WorkerKernels extends WorkerBlock {
    readonly set: KernelSet;
}
export declare function attachKernels(memory: WasmMemory, options?: AttachOptions): Result<WorkerKernels, KernelAttachError>;
export declare function canaryIntact(k: KernelInstance): boolean;
export declare function captureCall(memory: WasmMemory, kernel: KernelName, params: number, status: number, moduleSha256?: Uint8Array): KernelCapture;
export declare const captureEnd: ({ inputs, outputs }: KernelCapture) => number;
export declare function checksumU16Ts(words: Uint16Array): number;
export declare function compileKernels(source: ResponseLike | Promise<ResponseLike> | Uint8Array): Promise<WasmModule>;
export declare function crc32Ts(bytes: Uint8Array): number;
export declare function createMemoryLedger(): MemoryLedger;
export declare function createSmallestMemory(): WasmMemory;
export declare function createTerrainMemory(sizes: MemorySizes): Result<WasmMemory, MemoryError>;
export declare function createWorkHeap(memory: WasmMemory): WorkHeap;
export declare function decodeTileTs(payload: Uint8Array, codec: number, cells: TileCells, cols: number): boolean;
export declare function defaultStackPointer(module: WasmModule, memory: WasmMemory): number;
export declare function fillShaPattern(bytes: Uint8Array): Uint8Array;
export declare function fillTestWords(words: Uint16Array): Uint16Array;
export declare function filterTileTs(cells: TileCells, predictor: number, cols: number): Uint8Array;
export declare const headerWord: (memory: WasmMemory, field: number) => number;
export declare function instantiateKernels(module: WasmModule, memory: WasmMemory): Result<KernelInstance, KernelAttachError>;
export declare function isRay(pair: LosPair, { cellMm }: LosRules): boolean;
export declare function memoryClassFor(facts: MemoryFacts): MemoryClass;
export declare function readCapture(bytes: Uint8Array): Result<KernelCapture, {
    readonly code: 'kernel.capture';
    readonly reason: string;
}>;
export declare function reduceTilesTs(children: readonly (ChildTile | null)[], cols: number, rule: number, out: TileCells): ReducedTile;
export declare function replayCapture(capture: KernelCapture, memory: WasmMemory, set: KernelSet, ctx: number): ReplayResult;
export declare function runSelfTest(k: KernelInstance, now?: () => number): SelfTestResult;
export declare const scratchOffset: (index: number) => number;
export declare const stepsOf: ({ ax, ay, bx, by }: LosPair) => number;
export declare function stressStack(k: KernelInstance, job: StackStressJob): StackStressResult;
export declare function tileCases(set: KernelSet, worker: WorkerBlock): string[];
export declare function tsKernelSet(memory: WasmMemory): KernelSet;
export declare const u16At: (memory: WasmMemory, offset: number, count: number) => Uint16Array;
export declare const u32At: (memory: WasmMemory, offset: number, count: number) => Uint32Array;
export declare const u8At: (memory: WasmMemory, offset: number, count: number) => Uint8Array;
export declare function upsampleTileTs(sources: readonly UpsampleSource[], at: UpsamplePlace, out: TileCells): ReducedTile;
export declare function wasmKernelSet({ exports }: Pick<KernelInstance, 'exports'>): KernelSet;
export declare function writeCapture(capture: KernelCapture, deflate?: (bytes: Uint8Array) => Uint8Array): Uint8Array;
export declare function writeRecord<const L extends Readonly<Record<'BYTES', number>>>(memory: WasmMemory, offset: number, layout: L, fields: Readonly<Partial<Record<Exclude<keyof L, 'BYTES'>, number>>>): void;
```

## `@miltiadis/terrain/testing`

```ts
export interface CellsSpec {
    readonly cols: number;
    readonly cells: readonly (number | null)[];
}
export interface FramePages {
    readonly groundPage: number;
    readonly surfacePage: number;
    readonly canopyPage: number;
}
export interface FrameSpec {
    readonly cols: number;
    readonly rows: number;
    readonly ground: LayerSpec;
    readonly surface?: LayerSpec | null;
    readonly canopy?: LayerSpec | null;
    readonly ranks?: readonly number[];
}
export type LayerSpec = PlaneSpec | CellsSpec;
export interface PlaneSpec {
    readonly fill: number | null;
    readonly spots: readonly (readonly [
        number,
        number,
        number,
        number,
        number | null
    ])[];
}
export declare function builtKernels(): Promise<WasmModule>;
export declare function putFrame(memory: WasmMemory, spec: FrameSpec): FramePages;
```

## `@miltiadis/terrain/testing/analytic`

```ts
export declare const ANALYTIC_PACK_CELLS = 2048;
export interface AnalyticCell {
    readonly groundCm: number | null;
    readonly objectCm: number;
    readonly canopyCm: number;
    readonly landcover: number;
}
export declare const GROUND_CM = 10000;
export type GroundCm = (col: number, row: number) => number | null;
export declare const analyticGround: Readonly<Record<'plane' | 'tilted' | 'steep' | 'cone' | 'ridge' | 'wall' | 'hole' | 'sea', GroundCm>>;
export declare function analyticPackCell(col: number, row: number): AnalyticCell;
```

## `@miltiadis/terrain/testing/frame`

```ts
export interface CellsSpec {
    readonly cols: number;
    readonly cells: readonly (number | null)[];
}
export interface FramePages {
    readonly groundPage: number;
    readonly surfacePage: number;
    readonly canopyPage: number;
}
export interface FrameSpec {
    readonly cols: number;
    readonly rows: number;
    readonly ground: LayerSpec;
    readonly surface?: LayerSpec | null;
    readonly canopy?: LayerSpec | null;
    readonly ranks?: readonly number[];
}
export type LayerSpec = PlaneSpec | CellsSpec;
export interface PlaneSpec {
    readonly fill: number | null;
    readonly spots: readonly (readonly [
        number,
        number,
        number,
        number,
        number | null
    ])[];
}
export declare function putFrame(memory: WasmMemory, spec: FrameSpec): FramePages;
```
