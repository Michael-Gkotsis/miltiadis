<!-- GENERATED: by `pnpm tools api-report` (packages/tools/src/docs/api-report.ts) from the built declarations. Do not edit. -->

# API report: `@miltiadis/domain`

Every name that `@miltiadis/domain` exports, with its declaration (STD-CMT-18). A change here is a change of the public interface.

## `@miltiadis/domain`

```ts
export declare class AbortError extends CodedError {
    readonly name: string;
    constructor(code?: string, details?: ErrorDetails);
}
export interface BegunStep<S extends TimelineStep> {
    readonly step: S;
    readonly share: number;
}
export declare const BenchResult: z.ZodMiniObject<{
    kind: z.ZodMiniLiteral<"bench-result">;
    schemaVersion: z.ZodMiniLiteral<1>;
    runId: z.ZodMiniString<string>;
    commit: z.ZodMiniString<string>;
    startedAtMs: z.ZodMiniNumber<number>;
    hardwareProfileId: z.ZodMiniNullable<z.ZodMiniString<string>>;
    runtime: z.ZodMiniObject<{
        name: z.ZodMiniEnum<{
            "electron-renderer": "electron-renderer";
            "electron-utility": "electron-utility";
            node: "node";
        }>;
        node: z.ZodMiniString<string>;
        v8: z.ZodMiniString<string>;
        electron: z.ZodMiniNullable<z.ZodMiniString<string>>;
    }, z.core.$strict>;
    kernelSet: z.ZodMiniEnum<{
        none: "none";
        ts: "ts";
        wasm: "wasm";
    }>;
    calibration: z.ZodMiniObject<{
        arithmeticNsPerOp: z.ZodMiniNumber<number>;
        memoryWalkNsPerOp: z.ZodMiniNumber<number>;
    }, z.core.$strict>;
    results: z.ZodMiniArray<z.ZodMiniObject<{
        budgetId: z.ZodMiniString<string>;
        value: z.ZodMiniNumber<number>;
        unit: z.ZodMiniString<string>;
        samples: z.ZodMiniNumber<number>;
        processRuns: z.ZodMiniNumber<number>;
        checksum: z.ZodMiniNullable<z.ZodMiniString<string>>;
        counters: z.ZodMiniDefault<z.ZodMiniRecord<z.ZodMiniString<string>, z.ZodMiniNumber<number>>>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export type BenchResult = z.infer<typeof BenchResult>;
export type Brand<T, B extends string> = T & {
    readonly __brand: B;
};
export declare const BudgetFile: z.ZodMiniObject<{
    kind: z.ZodMiniLiteral<"perf-budgets">;
    schemaVersion: z.ZodMiniLiteral<1>;
    budgets: z.ZodMiniArray<z.ZodMiniObject<{
        id: z.ZodMiniString<string>;
        fixture: z.ZodMiniString<string>;
        metric: z.ZodMiniString<string>;
        stat: z.ZodMiniEnum<{
            max: "max";
            min: "min";
            p50: "p50";
            p95: "p95";
            p99: "p99";
            value: "value";
        }>;
        budget: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
        unit: z.ZodMiniString<string>;
        gate: z.ZodMiniEnum<{
            "ci-ratio": "ci-ratio";
            counter: "counter";
            "ref-machine": "ref-machine";
        }>;
        compare: z.ZodMiniEnum<{
            eq: "eq";
            max: "max";
            min: "min";
        }>;
        regress: z.ZodMiniDefault<z.ZodMiniNumber<number>>;
        since: z.ZodMiniString<string>;
        patterns: z.ZodMiniDefault<z.ZodMiniArray<z.ZodMiniString<string>>>;
        basis: z.ZodMiniEnum<{
            arithmetic: "arithmetic";
            estimate: "estimate";
            fact: "fact";
        }>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export type BudgetFile = z.infer<typeof BudgetFile>;
export declare const BuildManifest: z.ZodMiniObject<{
    kind: z.ZodMiniLiteral<"build-manifest">;
    schemaVersion: z.ZodMiniLiteral<1>;
    appVersion: z.ZodMiniString<string>;
    commit: z.ZodMiniString<string>;
    flavour: z.ZodMiniEnum<{
        e2e: "e2e";
        release: "release";
    }>;
    electron: z.ZodMiniString<string>;
    node: z.ZodMiniString<string>;
    typescript: z.ZodMiniString<string>;
    rustc: z.ZodMiniString<string>;
    lockHashes: z.ZodMiniObject<{
        pnpmLock: z.ZodMiniString<string>;
        cargoLock: z.ZodMiniString<string>;
    }, z.core.$strict>;
    kernels: z.ZodMiniObject<{
        sha256: z.ZodMiniString<string>;
        bytes: z.ZodMiniNumber<number>;
        abiVersion: z.ZodMiniNumber<number>;
        layoutHash: z.ZodMiniNumber<number>;
        builtOn: z.ZodMiniEnum<{
            linux: "linux";
            win32: "win32";
        }>;
    }, z.core.$strict>;
    fuses: z.ZodMiniRecord<z.ZodMiniString<string>, z.ZodMiniBoolean<boolean>>;
}, z.core.$strict>;
export type BuildManifest = z.infer<typeof BuildManifest>;
export type CatalogueError = DataError;
export type CompressFn = (state: Uint32Array, data: Uint8Array, offset: number, nBlocks: number) => void;
export interface CoordError {
    readonly code: 'coord.syntax' | 'coord.range' | 'coord.zone' | 'coord.grid-mismatch' | 'coord.degrees-datum' | MgrsParseError['code'];
}
export interface CoordinateText {
    readonly position: Geodetic;
    readonly grid: readonly [
        number,
        number
    ];
    readonly uncertaintyM: number;
}
export declare const DRAWING_LAYERS_MAX = 1024;
export declare const DRAWN_LENGTH_MAX_MM = 40100000000;
export declare class DataError extends CodedError {
    readonly name: string;
    readonly file: string | undefined;
    readonly field: string | undefined;
    constructor(code: string, where?: DataErrorWhere, details?: ErrorDetails);
}
export interface DataErrorWhere {
    readonly file?: string;
    readonly field?: string;
}
export type DatumId = 'wgs84' | 'ed50' | 'ggrs87';
export type Declination = Brand<number, 'Declination'>;
export interface DeflatePort {
    gzip(bytes: Uint8Array): Promise<Uint8Array>;
    zlib(bytes: Uint8Array): Promise<Uint8Array>;
}
export declare const DiagnosticData: {
    'app.start': z.ZodMiniObject<{
        appVersion: z.ZodMiniString<string>;
        electron: z.ZodMiniString<string>;
        platform: z.ZodMiniString<string>;
    }, z.core.$strict>;
    'app.ready': z.ZodMiniObject<{
        ms: z.ZodMiniNumber<number>;
    }, z.core.$strict>;
    'app.exit': z.ZodMiniObject<{
        code: z.ZodMiniNumber<number>;
    }, z.core.$strict>;
    'window.created': z.ZodMiniObject<{}, z.core.$strict>;
    'protocol.rejected': z.ZodMiniObject<{
        status: z.ZodMiniNumber<number>;
        reason: z.ZodMiniString<string>;
    }, z.core.$strict>;
    'ipc.rejected': z.ZodMiniObject<{
        channel: z.ZodMiniString<string>;
        code: z.ZodMiniString<string>;
    }, z.core.$strict>;
    'csp.violation': z.ZodMiniObject<{
        directive: z.ZodMiniString<string>;
        scheme: z.ZodMiniOptional<z.ZodMiniString<string>>;
    }, z.core.$strict>;
    'net.blocked': z.ZodMiniObject<{
        scheme: z.ZodMiniString<string>;
    }, z.core.$strict>;
    'storage.opened': z.ZodMiniObject<{
        ok: z.ZodMiniBoolean<boolean>;
        version: z.ZodMiniOptional<z.ZodMiniNumber<number>>;
        ms: z.ZodMiniOptional<z.ZodMiniNumber<number>>;
        code: z.ZodMiniOptional<z.ZodMiniString<string>>;
    }, z.core.$strict>;
    'storage.migrated': z.ZodMiniObject<{
        from: z.ZodMiniNumber<number>;
        to: z.ZodMiniNumber<number>;
    }, z.core.$strict>;
    'storage.rebuilt': z.ZodMiniObject<{
        reason: z.ZodMiniOptional<z.ZodMiniString<string>>;
        key: z.ZodMiniOptional<z.ZodMiniString<string>>;
    }, z.core.$strict>;
    'kernel.selftest': z.ZodMiniObject<{
        ok: z.ZodMiniBoolean<boolean>;
        code: z.ZodMiniOptional<z.ZodMiniString<string>>;
    }, z.core.$strict>;
    'graphics.checked': z.ZodMiniObject<{
        graphicsClass: z.ZodMiniEnum<{
            hardware: "hardware";
            none: "none";
            software: "software";
        }>;
        renderer: z.ZodMiniString<string>;
    }, z.core.$strict>;
    'gpu.probed': z.ZodMiniObject<{
        status: z.ZodMiniString<string>;
        reason: z.ZodMiniOptional<z.ZodMiniString<string>>;
    }, z.core.$strict>;
    'probe.completed': z.ZodMiniObject<{
        ms: z.ZodMiniNumber<number>;
    }, z.core.$strict>;
    'library.scanned': z.ZodMiniObject<{
        roots: z.ZodMiniNumber<number>;
        scanned: z.ZodMiniNumber<number>;
        indexed: z.ZodMiniNumber<number>;
        problems: z.ZodMiniNumber<number>;
        ms: z.ZodMiniNumber<number>;
    }, z.core.$strict>;
    'pack.indexed': z.ZodMiniObject<{
        status: z.ZodMiniString<string>;
        layers: z.ZodMiniNumber<number>;
        bytes: z.ZodMiniNumber<number>;
    }, z.core.$strict>;
    'pack.hash-mismatch': z.ZodMiniObject<{
        code: z.ZodMiniString<string>;
    }, z.core.$strict>;
    'pack.opened': z.ZodMiniObject<{
        layers: z.ZodMiniNumber<number>;
        ms: z.ZodMiniNumber<number>;
    }, z.core.$strict>;
    'pack.open-failed': z.ZodMiniObject<{
        code: z.ZodMiniString<string>;
    }, z.core.$strict>;
    'pack.closed': z.ZodMiniObject<{}, z.core.$strict>;
    'pack.deleted': z.ZodMiniObject<{}, z.core.$strict>;
    'pack.delete-failed': z.ZodMiniObject<{}, z.core.$strict>;
    'error.uncaught': z.ZodMiniObject<{
        source: z.ZodMiniString<string>;
        name: z.ZodMiniOptional<z.ZodMiniString<string>>;
        code: z.ZodMiniOptional<z.ZodMiniString<string>>;
        place: z.ZodMiniOptional<z.ZodMiniString<string>>;
        exitCode: z.ZodMiniOptional<z.ZodMiniNumber<number>>;
    }, z.core.$strict>;
};
export type DiagnosticData<E extends DiagnosticEvent = DiagnosticEvent> = z.infer<(typeof DiagnosticData)[E]>;
export declare const DiagnosticEvent: z.ZodMiniEnum<{
    "app.exit": "app.exit";
    "app.ready": "app.ready";
    "app.start": "app.start";
    "csp.violation": "csp.violation";
    "error.uncaught": "error.uncaught";
    "gpu.probed": "gpu.probed";
    "graphics.checked": "graphics.checked";
    "ipc.rejected": "ipc.rejected";
    "kernel.selftest": "kernel.selftest";
    "library.scanned": "library.scanned";
    "net.blocked": "net.blocked";
    "pack.closed": "pack.closed";
    "pack.delete-failed": "pack.delete-failed";
    "pack.deleted": "pack.deleted";
    "pack.hash-mismatch": "pack.hash-mismatch";
    "pack.indexed": "pack.indexed";
    "pack.open-failed": "pack.open-failed";
    "pack.opened": "pack.opened";
    "probe.completed": "probe.completed";
    "protocol.rejected": "protocol.rejected";
    "storage.migrated": "storage.migrated";
    "storage.opened": "storage.opened";
    "storage.rebuilt": "storage.rebuilt";
    "window.created": "window.created";
}>;
export type DiagnosticEvent = z.infer<typeof DiagnosticEvent>;
export declare const DiagnosticRecord: z.ZodMiniObject<{
    ts: z.ZodMiniNumber<number>;
    level: z.ZodMiniEnum<{
        debug: "debug";
        error: "error";
        info: "info";
        warn: "warn";
    }>;
    pkg: z.ZodMiniEnum<{
        main: "main";
        renderer: "renderer";
        storage: "storage";
        utility: "utility";
        worker: "worker";
    }>;
    event: z.ZodMiniEnum<{
        "app.exit": "app.exit";
        "app.ready": "app.ready";
        "app.start": "app.start";
        "csp.violation": "csp.violation";
        "error.uncaught": "error.uncaught";
        "gpu.probed": "gpu.probed";
        "graphics.checked": "graphics.checked";
        "ipc.rejected": "ipc.rejected";
        "kernel.selftest": "kernel.selftest";
        "library.scanned": "library.scanned";
        "net.blocked": "net.blocked";
        "pack.closed": "pack.closed";
        "pack.delete-failed": "pack.delete-failed";
        "pack.deleted": "pack.deleted";
        "pack.hash-mismatch": "pack.hash-mismatch";
        "pack.indexed": "pack.indexed";
        "pack.open-failed": "pack.open-failed";
        "pack.opened": "pack.opened";
        "probe.completed": "probe.completed";
        "protocol.rejected": "protocol.rejected";
        "storage.migrated": "storage.migrated";
        "storage.opened": "storage.opened";
        "storage.rebuilt": "storage.rebuilt";
        "window.created": "window.created";
    }>;
    data: z.ZodMiniRecord<z.ZodMiniString<string>, z.ZodMiniUnion<readonly [
        z.ZodMiniNumber<number>,
        z.ZodMiniBoolean<boolean>,
        z.ZodMiniString<string>
    ]>>;
}, z.core.$strict>;
export type DiagnosticRecord = z.infer<typeof DiagnosticRecord>;
export interface Ellipsoid {
    readonly semiMajorM: number;
    readonly semiMinorM: number;
    readonly flattening: number;
    readonly eccentricity: number;
    readonly eccentricitySquared: number;
    readonly rectifyingRadiusM: number;
    readonly forwardSeries: readonly number[];
    readonly inverseSeries: readonly number[];
}
export declare const EpochMs: z.ZodMiniNumber<number>;
export type ErrorData = Readonly<Record<string, string | number | boolean | null>>;
export interface ErrorDetails {
    readonly message?: string;
    readonly data?: ErrorData;
    readonly cause?: unknown;
}
export interface ErrorFacts {
    readonly name: string;
    readonly code?: string;
    readonly place?: string;
}
export interface ExtentE7 {
    readonly minLonE7: number;
    readonly minLatE7: number;
    readonly maxLonE7: number;
    readonly maxLatE7: number;
}
export declare const GREEK_GRID: TmGrid;
export declare const GRID_CELL_LADDER_MM: readonly [
    125,
    250,
    500,
    1000,
    2000,
    4000,
    8000,
    16000,
    32000,
    64000
];
export declare const GRID_MAX_CELLS = 65536;
export declare const GRID_TILE_CELLS = 512;
export interface GeoError {
    readonly code: 'geo.range' | 'geo.out-of-zone' | 'geo.out-of-area' | 'geo.no-convergence' | 'mgrs.polar';
}
export declare const GeoStatus: {
    readonly Ok: 0;
    readonly Range: 1;
    readonly OutOfZone: 2;
    readonly OutOfArea: 3;
};
export type GeoStatus = (typeof GeoStatus)[keyof typeof GeoStatus];
export interface GeodesicLine {
    readonly distanceM: number;
    readonly initial: TrueBearing;
    readonly final: TrueBearing;
}
export interface Geodetic {
    readonly latDeg: number;
    readonly lonDeg: number;
}
export declare const GpuProbe: z.ZodMiniDiscriminatedUnion<[
    z.ZodMiniObject<{
        status: z.ZodMiniLiteral<"unavailable">;
        reason: z.ZodMiniEnum<{
            "device-failed": "device-failed";
            limits: "limits";
            "no-adapter": "no-adapter";
            "no-api": "no-api";
            "software-adapter": "software-adapter";
        }>;
        detail: z.ZodMiniString<string>;
    }, z.core.$strict>,
    z.ZodMiniObject<{
        status: z.ZodMiniLiteral<"available">;
        vendor: z.ZodMiniString<string>;
        architecture: z.ZodMiniString<string>;
        device: z.ZodMiniString<string>;
        description: z.ZodMiniString<string>;
        isFallbackAdapter: z.ZodMiniBoolean<boolean>;
        maxTextureDimension2D: z.ZodMiniNumber<number>;
        maxStorageBufferBindingSize: z.ZodMiniNumber<number>;
        features: z.ZodMiniArray<z.ZodMiniString<string>>;
    }, z.core.$strict>
], "status">;
export type GpuProbe = z.infer<typeof GpuProbe>;
export type GridBearing = Brand<number, 'GridBearing'>;
export type GridConvergence = Brand<number, 'GridConvergence'>;
export interface GridFrame {
    readonly utmZone: number;
    readonly hemisphere: 'N' | 'S';
    readonly originEastingMm: number;
    readonly originNorthingMm: number;
    readonly cellMm: number;
    readonly cols: number;
    readonly rows: number;
    readonly levelCount: number;
}
export declare const GridFrameV1: z.ZodMiniObject<{
    utmZone: z.ZodMiniNumber<number>;
    hemisphere: z.ZodMiniEnum<{
        N: "N";
        S: "S";
    }>;
    originEastingMm: z.ZodMiniNumber<number>;
    originNorthingMm: z.ZodMiniNumber<number>;
    cellMm: z.ZodMiniLiteral<250 | 500 | 1000 | 2000 | 4000 | 8000 | 16000 | 32000 | 64000>;
    cols: z.ZodMiniNumber<number>;
    rows: z.ZodMiniNumber<number>;
    levelCount: z.ZodMiniNumber<number>;
    frameHash: z.ZodMiniString<string>;
}, z.core.$strict>;
export type GridLayer = NonNullable<PackManifest['analysisGrid']>['layers'][number];
export declare const GridLayerV2: z.ZodMiniObject<{
    key: z.ZodMiniEnum<{
        canopy: "canopy";
        elevation: "elevation";
        landcover: "landcover";
        surface: "surface";
    }>;
    format: z.ZodMiniLiteral<"gridstore">;
    file: z.ZodMiniEnum<{
        "canopy.tgs": "canopy.tgs";
        "elevation.tgs": "elevation.tgs";
        "landcover.tgs": "landcover.tgs";
        "surface.tgs": "surface.tgs";
    }>;
    bytes: z.ZodMiniNumber<number>;
    contentHash: z.ZodMiniString<string>;
    nativeLevel: z.ZodMiniNumber<number>;
    planes: z.ZodMiniArray<z.ZodMiniEnum<{
        max: "max";
        value: "value";
    }>>;
    sourceIxs: z.ZodMiniArray<z.ZodMiniNumber<number>>;
    verticalErrorMm: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
    acquiredOn: z.ZodMiniNullable<z.ZodMiniString<string>>;
    saturatedCells: z.ZodMiniNumber<number>;
}, z.core.$strict>;
export interface GridLeg {
    readonly bearing: GridBearing;
    readonly distanceM: number;
}
export interface GridRectMm {
    readonly westMm: number;
    readonly southMm: number;
    readonly eastMm: number;
    readonly northMm: number;
}
export interface GridView {
    readonly west: number;
    readonly south: number;
    readonly east: number;
    readonly north: number;
}
export declare const HardwareProfile: z.ZodMiniObject<{
    kind: z.ZodMiniLiteral<"hardware-profile">;
    schemaVersion: z.ZodMiniLiteral<1>;
    profileId: z.ZodMiniString<string>;
    capturedAtMs: z.ZodMiniNumber<number>;
    app: z.ZodMiniObject<{
        version: z.ZodMiniString<string>;
        commit: z.ZodMiniString<string>;
        flavour: z.ZodMiniEnum<{
            e2e: "e2e";
            release: "release";
        }>;
    }, z.core.$strict>;
    runtime: z.ZodMiniObject<{
        electron: z.ZodMiniString<string>;
        chromium: z.ZodMiniString<string>;
        node: z.ZodMiniString<string>;
        v8: z.ZodMiniString<string>;
        sqlite: z.ZodMiniString<string>;
    }, z.core.$strict>;
    os: z.ZodMiniObject<{
        platform: z.ZodMiniEnum<{
            linux: "linux";
            win32: "win32";
        }>;
        release: z.ZodMiniString<string>;
        arch: z.ZodMiniString<string>;
    }, z.core.$strict>;
    cpu: z.ZodMiniObject<{
        model: z.ZodMiniString<string>;
        logicalCores: z.ZodMiniNumber<number>;
        physicalCores: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
    }, z.core.$strict>;
    memory: z.ZodMiniObject<{
        totalBytes: z.ZodMiniNumber<number>;
        freeBytesAtProbe: z.ZodMiniNumber<number>;
    }, z.core.$strict>;
    isolation: z.ZodMiniObject<{
        window: z.ZodMiniBoolean<boolean>;
        worker: z.ZodMiniBoolean<boolean>;
    }, z.core.$strict>;
    buffers: z.ZodMiniObject<{
        maxSingleSharedBytes: z.ZodMiniNumber<number>;
        maxTotalSharedBytes: z.ZodMiniNumber<number>;
        maxWasmSharedPages: z.ZodMiniNumber<number>;
        commitChargedOnReserve: z.ZodMiniNullable<z.ZodMiniBoolean<boolean>>;
        atLimit: z.ZodMiniEnum<{
            crash: "crash";
            exception: "exception";
            "not-reached": "not-reached";
        }>;
    }, z.core.$strict>;
    rangedRead: z.ZodMiniObject<{
        fileBytes: z.ZodMiniNumber<number>;
        sequentialMbPerS: z.ZodMiniNumber<number>;
        range64kP50Ms: z.ZodMiniNumber<number>;
        range64kP95Ms: z.ZodMiniNumber<number>;
        nodeReadIntoShared: z.ZodMiniBoolean<boolean>;
    }, z.core.$strict>;
    workers: z.ZodMiniObject<{
        scaling: z.ZodMiniArray<z.ZodMiniObject<{
            workers: z.ZodMiniNumber<number>;
            throughputRatio: z.ZodMiniNumber<number>;
        }, z.core.$strict>>;
        knee: z.ZodMiniNumber<number>;
        utilityWorkerThreads: z.ZodMiniBoolean<boolean>;
    }, z.core.$strict>;
    graphics: z.ZodMiniObject<{
        webgl2: z.ZodMiniBoolean<boolean>;
        class: z.ZodMiniEnum<{
            hardware: "hardware";
            none: "none";
            software: "software";
        }>;
        vendor: z.ZodMiniString<string>;
        renderer: z.ZodMiniString<string>;
        maxTextureSize: z.ZodMiniNumber<number>;
        timerQuery: z.ZodMiniBoolean<boolean>;
    }, z.core.$strict>;
    webgpu: z.ZodMiniDiscriminatedUnion<[
        z.ZodMiniObject<{
            status: z.ZodMiniLiteral<"unavailable">;
            reason: z.ZodMiniEnum<{
                "device-failed": "device-failed";
                limits: "limits";
                "no-adapter": "no-adapter";
                "no-api": "no-api";
                "software-adapter": "software-adapter";
            }>;
            detail: z.ZodMiniString<string>;
        }, z.core.$strict>,
        z.ZodMiniObject<{
            status: z.ZodMiniLiteral<"available">;
            vendor: z.ZodMiniString<string>;
            architecture: z.ZodMiniString<string>;
            device: z.ZodMiniString<string>;
            description: z.ZodMiniString<string>;
            isFallbackAdapter: z.ZodMiniBoolean<boolean>;
            maxTextureDimension2D: z.ZodMiniNumber<number>;
            maxStorageBufferBindingSize: z.ZodMiniNumber<number>;
            features: z.ZodMiniArray<z.ZodMiniString<string>>;
        }, z.core.$strict>
    ], "status">;
    startup: z.ZodMiniObject<{
        coldFirstMapFrameMs: z.ZodMiniNumber<number>;
        secondMs: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
        thirdMs: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
    }, z.core.$strict>;
    frame: z.ZodMiniObject<{
        emptyMapP50Ms: z.ZodMiniNumber<number>;
        emptyMapP95Ms: z.ZodMiniNumber<number>;
        emptyMapP99Ms: z.ZodMiniNumber<number>;
    }, z.core.$strict>;
    calibration: z.ZodMiniObject<{
        arithmeticNsPerOp: z.ZodMiniNumber<number>;
        memoryWalkNsPerOp: z.ZodMiniNumber<number>;
    }, z.core.$strict>;
    power: z.ZodMiniObject<{
        onBatteryAtStart: z.ZodMiniBoolean<boolean>;
        onBatteryAtEnd: z.ZodMiniBoolean<boolean>;
    }, z.core.$strict>;
    kernelLoops: z.ZodMiniObject<{
        sightLineNsPerStep: z.ZodMiniNumber<number>;
        astarNsPerExpansion: z.ZodMiniNumber<number>;
        threefryNsPerBlock: z.ZodMiniNumber<number>;
        recordEncodeNsPerRecord: z.ZodMiniNumber<number>;
    }, z.core.$strict>;
    sustained: z.ZodMiniDiscriminatedUnion<[
        z.ZodMiniObject<{
            status: z.ZodMiniLiteral<"not-run">;
            reason: z.ZodMiniEnum<{
                cancelled: "cancelled";
                "on-battery": "on-battery";
                "quick-mode": "quick-mode";
            }>;
        }, z.core.$strict>,
        z.ZodMiniObject<{
            status: z.ZodMiniLiteral<"done">;
            workers: z.ZodMiniLiteral<3>;
            seconds: z.ZodMiniLiteral<300>;
            windowOpsPerS: z.ZodMiniArray<z.ZodMiniNumber<number>>;
            perWorkerLastMinuteOpsPerS: z.ZodMiniNumber<number>;
            singleSustainedOpsPerS: z.ZodMiniNumber<number>;
        }, z.core.$strict>
    ], "status">;
    storage: z.ZodMiniObject<{
        sqliteVersion: z.ZodMiniString<string>;
        fts5: z.ZodMiniBoolean<boolean>;
        rtree: z.ZodMiniBoolean<boolean>;
        walOk: z.ZodMiniBoolean<boolean>;
    }, z.core.$strict>;
}, z.core.$strict>;
export type HardwareProfile = z.infer<typeof HardwareProfile>;
export interface Hasher {
    update(bytes: Uint8Array): this;
    digest(): Uint8Array;
    reset(): void;
}
export interface HasherFactory {
    readonly id: 'sha256-ts' | 'sha256-wasm' | 'sha256-node';
    create(): Hasher;
}
export declare class InvariantError extends CodedError {
    readonly name: string;
}
export type ItemId = number;
export declare const LAYER_GROUP_IDS: readonly [
    'imagery',
    'landcover',
    'water',
    'hillshade',
    'contours',
    'roads',
    'buildings',
    'labels',
    'mgrs-grid',
    'measure',
    'range-rings',
    'analysis'
];
export declare const LAYER_SECTION_IDS: readonly [
    'ground',
    'ways',
    'names',
    'drawings'
];
export type LayerGroupId = (typeof LAYER_GROUP_IDS)[number];
export type LayerSectionId = (typeof LAYER_SECTION_IDS)[number];
export interface LineFigure {
    readonly small: string;
    readonly main: string;
    readonly tenth: string;
}
export type LogDiagnostic = <E extends DiagnosticEvent>(level: DiagnosticRecord['level'], pkg: DiagnosticRecord['pkg'], event: E, data: DiagnosticData<NoInfer<E>>) => void;
export declare const MAP_SHEET_MAX_BYTES = 262144;
export declare const MOST_SHEETS = 5;
export declare const MOST_SHEETS_SHOWN = 256;
export declare const MOST_SHEET_POINTS = 200;
export type MagneticBearing = Brand<number, 'MagneticBearing'>;
export type MapSheet = z.infer<typeof MapSheetV1>;
export declare const MapSheetV1: z.ZodMiniObject<{
    kind: z.ZodMiniLiteral<"map-sheet">;
    schemaVersion: z.ZodMiniLiteral<1>;
    sheetId: z.ZodMiniString<string>;
    packId: z.ZodMiniString<string>;
    name: z.ZodMiniString<unknown>;
    source: z.ZodMiniString<unknown>;
    marking: z.ZodMiniString<unknown>;
    file: z.ZodMiniObject<{
        format: z.ZodMiniEnum<{
            bmp: "bmp";
            jpeg: "jpeg";
            pdf: "pdf";
            png: "png";
            tiff: "tiff";
            tiles: "tiles";
            webp: "webp";
        }>;
        name: z.ZodMiniString<unknown>;
        bytes: z.ZodMiniNumber<number>;
        sha256: z.ZodMiniString<string>;
        page: z.ZodMiniNullable<z.ZodMiniNumber<unknown>>;
        dpi: z.ZodMiniNullable<z.ZodMiniNumber<unknown>>;
        layersOff: z.ZodMiniArray<z.ZodMiniString<unknown>>;
        widthPx: z.ZodMiniNumber<unknown>;
        heightPx: z.ZodMiniNumber<unknown>;
        isKept: z.ZodMiniBoolean<boolean>;
    }, z.core.$strict>;
    placed: z.ZodMiniDiscriminatedUnion<[
        z.ZodMiniObject<{
            by: z.ZodMiniLiteral<"points">;
            grid: z.ZodMiniEnum<{
                "ed50-utm": "ed50-utm";
                "ggrs87-tm87": "ggrs87-tm87";
                "pack-frame": "pack-frame";
                "wgs84-geo": "wgs84-geo";
                "wgs84-utm": "wgs84-utm";
            }>;
            utmZone: z.ZodMiniNullable<z.ZodMiniNumber<unknown>>;
            paper: z.ZodMiniEnum<{
                angled: "angled";
                bent: "bent";
                flat: "flat";
            }>;
            points: z.ZodMiniArray<z.ZodMiniObject<{
                id: z.ZodMiniNumber<unknown>;
                at: z.ZodMiniObject<{
                    xMilli: z.ZodMiniNumber<unknown>;
                    yMilli: z.ZodMiniNumber<unknown>;
                }, z.core.$strict>;
                east: z.ZodMiniNumber<unknown>;
                north: z.ZodMiniNumber<unknown>;
                isUsed: z.ZodMiniBoolean<boolean>;
            }, z.core.$strict>>;
            offMm: z.ZodMiniNumber<unknown>;
        }, z.core.$strict>,
        z.ZodMiniObject<{
            by: z.ZodMiniLiteral<"file">;
            crs: z.ZodMiniString<unknown>;
        }, z.core.$strict>
    ], "by">;
    margin: z.ZodMiniNullable<z.ZodMiniArray<z.ZodMiniObject<{
        xMilli: z.ZodMiniNumber<unknown>;
        yMilli: z.ZodMiniNumber<unknown>;
    }, z.core.$strict>>>;
    isWhiteClear: z.ZodMiniBoolean<boolean>;
    picture: z.ZodMiniObject<{
        bytes: z.ZodMiniNumber<number>;
        sha256: z.ZodMiniString<string>;
        minZoom: z.ZodMiniNumber<unknown>;
        maxZoom: z.ZodMiniNumber<unknown>;
        pixelMm: z.ZodMiniNumber<unknown>;
        extentE7: z.ZodMiniObject<{
            minLonE7: z.ZodMiniNumber<unknown>;
            minLatE7: z.ZodMiniNumber<unknown>;
            maxLonE7: z.ZodMiniNumber<unknown>;
            maxLatE7: z.ZodMiniNumber<unknown>;
        }, z.core.$strict>;
    }, z.core.$strict>;
}, z.core.$strict>;
export declare const MapViewV1: z.ZodMiniObject<{
    latE8: z.ZodMiniNumber<unknown>;
    lonE8: z.ZodMiniNumber<unknown>;
    zoomMilli: z.ZodMiniNumber<unknown>;
    bearingMilliDeg: z.ZodMiniNumber<unknown>;
    pitchMilliDeg: z.ZodMiniNumber<unknown>;
    is3d: z.ZodMiniBoolean<boolean>;
    heightScaleMilli: z.ZodMiniNumber<unknown>;
    centreHeightMm: z.ZodMiniNullable<z.ZodMiniNumber<unknown>>;
}, z.core.$strict>;
export interface MgrsCell {
    readonly ref: MgrsRef;
    readonly southWest: Geodetic;
    readonly sizeM: number;
}
export interface MgrsGridBuffers {
    coords: Float64Array;
    lineStart: Uint32Array;
    labels: MgrsGridLabel[];
}
export interface MgrsGridCounts {
    readonly lines: number;
    readonly vertices: number;
    readonly levelM: number;
}
export type MgrsGridLabel = MgrsLineLabel | MgrsSquareLabel;
export interface MgrsLineLabel {
    readonly kind: 'easting' | 'northing';
    readonly text: string;
    readonly line: number;
    readonly valueM: number;
    readonly latDeg: number;
    readonly lonDeg: number;
}
export interface MgrsParseError {
    readonly code: 'mgrs.syntax' | 'mgrs.zone' | 'mgrs.band' | 'mgrs.letters' | 'mgrs.digits' | 'mgrs.polar';
}
export interface MgrsRef {
    readonly zone: UtmZone;
    readonly band: string;
    readonly square: string;
    readonly easting: number;
    readonly northing: number;
    readonly digits: 0 | 1 | 2 | 3 | 4 | 5;
}
export interface MgrsSquareLabel {
    readonly kind: 'square';
    readonly text: string;
    readonly latDeg: number;
    readonly lonDeg: number;
}
export declare const OVERVIEW_ZOOM_MAX = 8;
export type OverviewManifest = z.infer<typeof OverviewManifestV1>;
export declare const OverviewManifestV1: z.ZodMiniObject<{
    kind: z.ZodMiniLiteral<"overview-pack">;
    schemaVersion: z.ZodMiniLiteral<1>;
    id: z.ZodMiniString<string>;
    name: z.ZodMiniString<string>;
    description: z.ZodMiniString<string>;
    fictional: z.ZodMiniBoolean<boolean>;
    contentHash: z.ZodMiniString<string>;
    builtOn: z.ZodMiniString<string>;
    builder: z.ZodMiniObject<{
        version: z.ZodMiniString<string>;
        gdal: z.ZodMiniString<string>;
        proj: z.ZodMiniString<string>;
    }, z.core.$strict>;
    extentE7: z.ZodMiniObject<{
        minLonE7: z.ZodMiniNumber<number>;
        minLatE7: z.ZodMiniNumber<number>;
        maxLonE7: z.ZodMiniNumber<number>;
        maxLatE7: z.ZodMiniNumber<number>;
    }, z.core.$strict>;
    sources: z.ZodMiniArray<z.ZodMiniObject<{
        id: z.ZodMiniString<string>;
        title: z.ZodMiniString<string>;
        role: z.ZodMiniEnum<{
            elevation: "elevation";
            imagery: "imagery";
            vector: "vector";
        }>;
        licence: z.ZodMiniString<string>;
        attribution: z.ZodMiniString<string>;
        acquiredOn: z.ZodMiniNullable<z.ZodMiniString<string>>;
        fileSha256: z.ZodMiniString<string>;
        fileCount: z.ZodMiniNumber<number>;
    }, z.core.$strict>>;
    licence: z.ZodMiniString<string>;
    attribution: z.ZodMiniString<string>;
    layers: z.ZodMiniArray<z.ZodMiniObject<{
        format: z.ZodMiniLiteral<"pmtiles">;
        encoding: z.ZodMiniEnum<{
            jpeg: "jpeg";
            mvt: "mvt";
            png: "png";
            "terrarium-png": "terrarium-png";
            webp: "webp";
        }>;
        path: z.ZodMiniString<string>;
        bytes: z.ZodMiniNumber<number>;
        fileSha256: z.ZodMiniString<string>;
        contentHash: z.ZodMiniString<string>;
        tileSizePx: z.ZodMiniNullable<z.ZodMiniUnion<readonly [
            z.ZodMiniLiteral<256>,
            z.ZodMiniLiteral<512>
        ]>>;
        tileCount: z.ZodMiniNumber<number>;
        sourceCellMm: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
        vectorLayers: z.ZodMiniArray<z.ZodMiniString<string>>;
        demStepInv: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
        noDataFilled: z.ZodMiniBoolean<boolean>;
        verticalErrorMm: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
        acquiredOn: z.ZodMiniNullable<z.ZodMiniString<string>>;
        key: z.ZodMiniEnum<{
            basemap: "basemap";
            elevation: "elevation";
        }>;
        minZoom: z.ZodMiniNumber<number>;
        maxZoom: z.ZodMiniNumber<number>;
    }, z.core.$strict>>;
    area: z.ZodMiniNullable<z.ZodMiniObject<{
        id: z.ZodMiniString<string>;
        name: z.ZodMiniString<string>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export declare const PACK_ATTRIBUTION_MAX = 2000;
export declare const PACK_MANIFEST_MAX_BYTES = 8388608;
export declare const PACK_ORIGINALS_MAX = 10000;
export declare const PACK_SHAPES: readonly [
    'road',
    'path',
    'water',
    'waterway',
    'building',
    'wood',
    'place',
    'peak'
];
export declare const PACK_ZOOM_MAX = 24;
export declare const PRINT_PAPERS: readonly [
    'a4',
    'a3'
];
export declare const PRINT_SCALES: readonly [
    5000,
    10000,
    25000,
    50000,
    100000,
    250000
];
export declare const PRINT_TURNS: readonly [
    'wide',
    'tall'
];
export declare const PROJECT_ENTRY_MAX_BYTES = 67108864;
export declare const PROJECT_MANIFEST_MAX_BYTES = 262144;
export interface PackCatalogue {
    list(query: {
        readonly sort: PackSort;
        readonly after?: PackCursor | undefined;
        readonly limit: number;
    }): Promise<Result<{
        readonly rows: readonly PackSummary[];
        readonly next: PackCursor | null;
    }, CatalogueError>>;
    get(item: ItemId): Promise<Result<PackDetail, CatalogueError>>;
    intersecting(extent: ExtentE7): Promise<Result<readonly PackSummary[], CatalogueError>>;
}
export interface PackCursor {
    readonly key: string | number;
    readonly item: ItemId;
}
export interface PackDetail extends PackSummary {
    readonly layers: readonly PackDetailLayer[];
    readonly sources: PackManifestAsV1['sources'];
}
export interface PackDetailLayer {
    readonly key: string;
    readonly format: 'pmtiles' | 'gridstore';
    readonly cellMm: number | null;
    readonly path: string;
    readonly bytes: number;
    readonly contentHash: string;
}
export type PackFieldV4 = 'isEstimate' | 'objects' | 'joinedFrom' | 'area' | 'height';
export interface PackFrame {
    readonly utmZone: UtmZone;
    readonly hemisphere: 'N' | 'S';
    readonly originEastingM: number;
    readonly originNorthingM: number;
    readonly widthM: number;
    readonly heightM: number;
}
export type PackLayer = z.infer<typeof PackLayerV4>;
export declare const PackLayerV1: z.ZodMiniObject<{
    key: z.ZodMiniEnum<{
        basemap: "basemap";
        contours: "contours";
        elevation: "elevation";
        imagery: "imagery";
    }>;
    format: z.ZodMiniLiteral<"pmtiles">;
    encoding: z.ZodMiniEnum<{
        jpeg: "jpeg";
        mvt: "mvt";
        png: "png";
        "terrarium-png": "terrarium-png";
        webp: "webp";
    }>;
    path: z.ZodMiniString<string>;
    bytes: z.ZodMiniNumber<number>;
    fileSha256: z.ZodMiniString<string>;
    contentHash: z.ZodMiniString<string>;
    minZoom: z.ZodMiniNumber<number>;
    maxZoom: z.ZodMiniNumber<number>;
    tileSizePx: z.ZodMiniNullable<z.ZodMiniUnion<readonly [
        z.ZodMiniLiteral<256>,
        z.ZodMiniLiteral<512>
    ]>>;
    tileCount: z.ZodMiniNumber<number>;
    sourceCellMm: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
    vectorLayers: z.ZodMiniArray<z.ZodMiniString<string>>;
    demStepInv: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
    noDataFilled: z.ZodMiniBoolean<boolean>;
}, z.core.$strict>;
export declare const PackLayerV2: z.ZodMiniObject<{
    key: z.ZodMiniEnum<{
        basemap: "basemap";
        contours: "contours";
        elevation: "elevation";
        imagery: "imagery";
    }>;
    format: z.ZodMiniLiteral<"pmtiles">;
    encoding: z.ZodMiniEnum<{
        jpeg: "jpeg";
        mvt: "mvt";
        png: "png";
        "terrarium-png": "terrarium-png";
        webp: "webp";
    }>;
    path: z.ZodMiniString<string>;
    bytes: z.ZodMiniNumber<number>;
    fileSha256: z.ZodMiniString<string>;
    contentHash: z.ZodMiniString<string>;
    minZoom: z.ZodMiniNumber<number>;
    maxZoom: z.ZodMiniNumber<number>;
    tileSizePx: z.ZodMiniNullable<z.ZodMiniUnion<readonly [
        z.ZodMiniLiteral<256>,
        z.ZodMiniLiteral<512>
    ]>>;
    tileCount: z.ZodMiniNumber<number>;
    sourceCellMm: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
    vectorLayers: z.ZodMiniArray<z.ZodMiniString<string>>;
    demStepInv: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
    noDataFilled: z.ZodMiniBoolean<boolean>;
    verticalErrorMm: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
    acquiredOn: z.ZodMiniNullable<z.ZodMiniString<string>>;
}, z.core.$strict>;
export declare const PackLayerV4: z.ZodMiniObject<{
    format: z.ZodMiniLiteral<"pmtiles">;
    encoding: z.ZodMiniEnum<{
        jpeg: "jpeg";
        mvt: "mvt";
        png: "png";
        "terrarium-png": "terrarium-png";
        webp: "webp";
    }>;
    path: z.ZodMiniString<string>;
    bytes: z.ZodMiniNumber<number>;
    fileSha256: z.ZodMiniString<string>;
    contentHash: z.ZodMiniString<string>;
    tileSizePx: z.ZodMiniNullable<z.ZodMiniUnion<readonly [
        z.ZodMiniLiteral<256>,
        z.ZodMiniLiteral<512>
    ]>>;
    tileCount: z.ZodMiniNumber<number>;
    sourceCellMm: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
    vectorLayers: z.ZodMiniArray<z.ZodMiniString<string>>;
    demStepInv: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
    noDataFilled: z.ZodMiniBoolean<boolean>;
    verticalErrorMm: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
    acquiredOn: z.ZodMiniNullable<z.ZodMiniString<string>>;
    minZoom: z.ZodMiniNumber<number>;
    maxZoom: z.ZodMiniNumber<number>;
    key: z.ZodMiniEnum<{
        basemap: "basemap";
        contours: "contours";
        elevation: "elevation";
        imagery: "imagery";
        objects: "objects";
        surface: "surface";
    }>;
}, z.core.$strict>;
export type PackManifest = z.infer<typeof PackManifestV4>;
export type PackManifestAsV1 = z.infer<typeof PackManifestV1>;
export declare const PackManifestV1: z.ZodMiniObject<{
    kind: z.ZodMiniLiteral<"terrain-pack">;
    schemaVersion: z.ZodMiniLiteral<1>;
    id: z.ZodMiniString<string>;
    name: z.ZodMiniString<string>;
    description: z.ZodMiniString<string>;
    fictional: z.ZodMiniBoolean<boolean>;
    contentHash: z.ZodMiniString<string>;
    inputsHash: z.ZodMiniString<string>;
    builtOn: z.ZodMiniString<string>;
    builder: z.ZodMiniObject<{
        version: z.ZodMiniString<string>;
        gdal: z.ZodMiniString<string>;
        proj: z.ZodMiniString<string>;
    }, z.core.$strict>;
    frame: z.ZodMiniObject<{
        utmZone: z.ZodMiniNumber<number>;
        hemisphere: z.ZodMiniEnum<{
            N: "N";
            S: "S";
        }>;
        originEastingM: z.ZodMiniNumber<number>;
        originNorthingM: z.ZodMiniNumber<number>;
        widthM: z.ZodMiniNumber<number>;
        heightM: z.ZodMiniNumber<number>;
    }, z.core.$strict>;
    extentE7: z.ZodMiniObject<{
        minLonE7: z.ZodMiniNumber<number>;
        minLatE7: z.ZodMiniNumber<number>;
        maxLonE7: z.ZodMiniNumber<number>;
        maxLatE7: z.ZodMiniNumber<number>;
    }, z.core.$strict>;
    grid: z.ZodMiniObject<{
        maxScaleErrorPpm: z.ZodMiniNumber<number>;
        convergence: z.ZodMiniObject<{
            c0: z.ZodMiniNumber<number>;
            cE: z.ZodMiniNumber<number>;
            cN: z.ZodMiniNumber<number>;
            maxFitError: z.ZodMiniNumber<number>;
        }, z.core.$strict>;
    }, z.core.$strict>;
    magnetic: z.ZodMiniObject<{
        model: z.ZodMiniLiteral<"WMM2025">;
        validUntil: z.ZodMiniString<string>;
        evaluatedOn: z.ZodMiniString<string>;
        declinationMicroDeg: z.ZodMiniNumber<number>;
        annualChangeMicroDeg: z.ZodMiniNumber<number>;
    }, z.core.$strict>;
    resolution: z.ZodMiniObject<{
        finestCellMm: z.ZodMiniNumber<number>;
    }, z.core.$strict>;
    verticalDatum: z.ZodMiniString<string>;
    sources: z.ZodMiniArray<z.ZodMiniObject<{
        id: z.ZodMiniString<string>;
        title: z.ZodMiniString<string>;
        role: z.ZodMiniEnum<{
            elevation: "elevation";
            imagery: "imagery";
            vector: "vector";
        }>;
        licence: z.ZodMiniString<string>;
        attribution: z.ZodMiniString<string>;
        acquiredOn: z.ZodMiniNullable<z.ZodMiniString<string>>;
        fileSha256: z.ZodMiniString<string>;
    }, z.core.$strict>>;
    licence: z.ZodMiniString<string>;
    attribution: z.ZodMiniString<string>;
    layers: z.ZodMiniArray<z.ZodMiniObject<{
        key: z.ZodMiniEnum<{
            basemap: "basemap";
            contours: "contours";
            elevation: "elevation";
            imagery: "imagery";
        }>;
        format: z.ZodMiniLiteral<"pmtiles">;
        encoding: z.ZodMiniEnum<{
            jpeg: "jpeg";
            mvt: "mvt";
            png: "png";
            "terrarium-png": "terrarium-png";
            webp: "webp";
        }>;
        path: z.ZodMiniString<string>;
        bytes: z.ZodMiniNumber<number>;
        fileSha256: z.ZodMiniString<string>;
        contentHash: z.ZodMiniString<string>;
        minZoom: z.ZodMiniNumber<number>;
        maxZoom: z.ZodMiniNumber<number>;
        tileSizePx: z.ZodMiniNullable<z.ZodMiniUnion<readonly [
            z.ZodMiniLiteral<256>,
            z.ZodMiniLiteral<512>
        ]>>;
        tileCount: z.ZodMiniNumber<number>;
        sourceCellMm: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
        vectorLayers: z.ZodMiniArray<z.ZodMiniString<string>>;
        demStepInv: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
        noDataFilled: z.ZodMiniBoolean<boolean>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export declare const PackManifestV2: z.ZodMiniObject<{
    kind: z.ZodMiniLiteral<"terrain-pack">;
    id: z.ZodMiniString<string>;
    name: z.ZodMiniString<string>;
    description: z.ZodMiniString<string>;
    fictional: z.ZodMiniBoolean<boolean>;
    contentHash: z.ZodMiniString<string>;
    inputsHash: z.ZodMiniString<string>;
    builtOn: z.ZodMiniString<string>;
    builder: z.ZodMiniObject<{
        version: z.ZodMiniString<string>;
        gdal: z.ZodMiniString<string>;
        proj: z.ZodMiniString<string>;
    }, z.core.$strict>;
    frame: z.ZodMiniObject<{
        utmZone: z.ZodMiniNumber<number>;
        hemisphere: z.ZodMiniEnum<{
            N: "N";
            S: "S";
        }>;
        originEastingM: z.ZodMiniNumber<number>;
        originNorthingM: z.ZodMiniNumber<number>;
        widthM: z.ZodMiniNumber<number>;
        heightM: z.ZodMiniNumber<number>;
    }, z.core.$strict>;
    extentE7: z.ZodMiniObject<{
        minLonE7: z.ZodMiniNumber<number>;
        minLatE7: z.ZodMiniNumber<number>;
        maxLonE7: z.ZodMiniNumber<number>;
        maxLatE7: z.ZodMiniNumber<number>;
    }, z.core.$strict>;
    grid: z.ZodMiniObject<{
        maxScaleErrorPpm: z.ZodMiniNumber<number>;
        convergence: z.ZodMiniObject<{
            c0: z.ZodMiniNumber<number>;
            cE: z.ZodMiniNumber<number>;
            cN: z.ZodMiniNumber<number>;
            maxFitError: z.ZodMiniNumber<number>;
        }, z.core.$strict>;
    }, z.core.$strict>;
    magnetic: z.ZodMiniObject<{
        model: z.ZodMiniLiteral<"WMM2025">;
        validUntil: z.ZodMiniString<string>;
        evaluatedOn: z.ZodMiniString<string>;
        declinationMicroDeg: z.ZodMiniNumber<number>;
        annualChangeMicroDeg: z.ZodMiniNumber<number>;
    }, z.core.$strict>;
    resolution: z.ZodMiniObject<{
        finestCellMm: z.ZodMiniNumber<number>;
    }, z.core.$strict>;
    verticalDatum: z.ZodMiniString<string>;
    licence: z.ZodMiniString<string>;
    attribution: z.ZodMiniString<string>;
    schemaVersion: z.ZodMiniLiteral<2>;
    sources: z.ZodMiniArray<z.ZodMiniObject<{
        id: z.ZodMiniString<string>;
        title: z.ZodMiniString<string>;
        role: z.ZodMiniEnum<{
            elevation: "elevation";
            imagery: "imagery";
            vector: "vector";
        }>;
        licence: z.ZodMiniString<string>;
        attribution: z.ZodMiniString<string>;
        acquiredOn: z.ZodMiniNullable<z.ZodMiniString<string>>;
        fileSha256: z.ZodMiniString<string>;
        verticalErrorMm: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
        verticalErrorBasis: z.ZodMiniNullable<z.ZodMiniEnum<{
            "declared-by-user": "declared-by-user";
            "le90-converted": "le90-converted";
            rmse: "rmse";
        }>>;
        nativeCellMm: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
    }, z.core.$strict>>;
    layers: z.ZodMiniArray<z.ZodMiniObject<{
        key: z.ZodMiniEnum<{
            basemap: "basemap";
            contours: "contours";
            elevation: "elevation";
            imagery: "imagery";
        }>;
        format: z.ZodMiniLiteral<"pmtiles">;
        encoding: z.ZodMiniEnum<{
            jpeg: "jpeg";
            mvt: "mvt";
            png: "png";
            "terrarium-png": "terrarium-png";
            webp: "webp";
        }>;
        path: z.ZodMiniString<string>;
        bytes: z.ZodMiniNumber<number>;
        fileSha256: z.ZodMiniString<string>;
        contentHash: z.ZodMiniString<string>;
        minZoom: z.ZodMiniNumber<number>;
        maxZoom: z.ZodMiniNumber<number>;
        tileSizePx: z.ZodMiniNullable<z.ZodMiniUnion<readonly [
            z.ZodMiniLiteral<256>,
            z.ZodMiniLiteral<512>
        ]>>;
        tileCount: z.ZodMiniNumber<number>;
        sourceCellMm: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
        vectorLayers: z.ZodMiniArray<z.ZodMiniString<string>>;
        demStepInv: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
        noDataFilled: z.ZodMiniBoolean<boolean>;
        verticalErrorMm: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
        acquiredOn: z.ZodMiniNullable<z.ZodMiniString<string>>;
    }, z.core.$strict>>;
    analysisGrid: z.ZodMiniNullable<z.ZodMiniObject<{
        frame: z.ZodMiniObject<{
            utmZone: z.ZodMiniNumber<number>;
            hemisphere: z.ZodMiniEnum<{
                N: "N";
                S: "S";
            }>;
            originEastingMm: z.ZodMiniNumber<number>;
            originNorthingMm: z.ZodMiniNumber<number>;
            cellMm: z.ZodMiniLiteral<250 | 500 | 1000 | 2000 | 4000 | 8000 | 16000 | 32000 | 64000>;
            cols: z.ZodMiniNumber<number>;
            rows: z.ZodMiniNumber<number>;
            levelCount: z.ZodMiniNumber<number>;
            frameHash: z.ZodMiniString<string>;
        }, z.core.$strict>;
        layers: z.ZodMiniArray<z.ZodMiniObject<{
            key: z.ZodMiniEnum<{
                canopy: "canopy";
                elevation: "elevation";
                landcover: "landcover";
                surface: "surface";
            }>;
            format: z.ZodMiniLiteral<"gridstore">;
            file: z.ZodMiniEnum<{
                "canopy.tgs": "canopy.tgs";
                "elevation.tgs": "elevation.tgs";
                "landcover.tgs": "landcover.tgs";
                "surface.tgs": "surface.tgs";
            }>;
            bytes: z.ZodMiniNumber<number>;
            contentHash: z.ZodMiniString<string>;
            nativeLevel: z.ZodMiniNumber<number>;
            planes: z.ZodMiniArray<z.ZodMiniEnum<{
                max: "max";
                value: "value";
            }>>;
            sourceIxs: z.ZodMiniArray<z.ZodMiniNumber<number>>;
            verticalErrorMm: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
            acquiredOn: z.ZodMiniNullable<z.ZodMiniString<string>>;
            saturatedCells: z.ZodMiniNumber<number>;
        }, z.core.$strict>>;
        surfaceClasses: z.ZodMiniArray<z.ZodMiniObject<{
            code: z.ZodMiniNumber<number>;
            key: z.ZodMiniString<string>;
            label: z.ZodMiniString<string>;
        }, z.core.$strict>>;
        quantisation: z.ZodMiniLiteral<"floor(m*100+0.5)">;
    }, z.core.$strict>>;
}, z.core.$strict>;
export declare const PackManifestV4: z.ZodMiniObject<{
    kind: z.ZodMiniLiteral<"terrain-pack">;
    id: z.ZodMiniString<string>;
    name: z.ZodMiniString<string>;
    description: z.ZodMiniString<string>;
    fictional: z.ZodMiniBoolean<boolean>;
    contentHash: z.ZodMiniString<string>;
    inputsHash: z.ZodMiniString<string>;
    builtOn: z.ZodMiniString<string>;
    builder: z.ZodMiniObject<{
        version: z.ZodMiniString<string>;
        gdal: z.ZodMiniString<string>;
        proj: z.ZodMiniString<string>;
    }, z.core.$strict>;
    frame: z.ZodMiniObject<{
        utmZone: z.ZodMiniNumber<number>;
        hemisphere: z.ZodMiniEnum<{
            N: "N";
            S: "S";
        }>;
        originEastingM: z.ZodMiniNumber<number>;
        originNorthingM: z.ZodMiniNumber<number>;
        widthM: z.ZodMiniNumber<number>;
        heightM: z.ZodMiniNumber<number>;
    }, z.core.$strict>;
    extentE7: z.ZodMiniObject<{
        minLonE7: z.ZodMiniNumber<number>;
        minLatE7: z.ZodMiniNumber<number>;
        maxLonE7: z.ZodMiniNumber<number>;
        maxLatE7: z.ZodMiniNumber<number>;
    }, z.core.$strict>;
    grid: z.ZodMiniObject<{
        maxScaleErrorPpm: z.ZodMiniNumber<number>;
        convergence: z.ZodMiniObject<{
            c0: z.ZodMiniNumber<number>;
            cE: z.ZodMiniNumber<number>;
            cN: z.ZodMiniNumber<number>;
            maxFitError: z.ZodMiniNumber<number>;
        }, z.core.$strict>;
    }, z.core.$strict>;
    magnetic: z.ZodMiniObject<{
        model: z.ZodMiniLiteral<"WMM2025">;
        validUntil: z.ZodMiniString<string>;
        evaluatedOn: z.ZodMiniString<string>;
        declinationMicroDeg: z.ZodMiniNumber<number>;
        annualChangeMicroDeg: z.ZodMiniNumber<number>;
    }, z.core.$strict>;
    resolution: z.ZodMiniObject<{
        finestCellMm: z.ZodMiniNumber<number>;
    }, z.core.$strict>;
    verticalDatum: z.ZodMiniString<string>;
    licence: z.ZodMiniString<string>;
    quality: z.ZodMiniNullable<z.ZodMiniEnum<{
        exact: "exact";
        smaller: "smaller";
    }>>;
    attribution: z.ZodMiniString<string>;
    schemaVersion: z.ZodMiniLiteral<4>;
    sources: z.ZodMiniArray<z.ZodMiniObject<{
        id: z.ZodMiniString<string>;
        title: z.ZodMiniString<string>;
        role: z.ZodMiniEnum<{
            elevation: "elevation";
            imagery: "imagery";
            vector: "vector";
        }>;
        licence: z.ZodMiniString<string>;
        acquiredOn: z.ZodMiniNullable<z.ZodMiniString<string>>;
        verticalErrorMm: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
        verticalErrorBasis: z.ZodMiniNullable<z.ZodMiniEnum<{
            "declared-by-user": "declared-by-user";
            "le90-converted": "le90-converted";
            rmse: "rmse";
        }>>;
        nativeCellMm: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
        attribution: z.ZodMiniString<string>;
        fileSha256: z.ZodMiniString<string>;
        fileCount: z.ZodMiniNumber<number>;
        difference: z.ZodMiniNullable<z.ZodMiniObject<{
            rmsMm: z.ZodMiniNumber<number>;
            p95Mm: z.ZodMiniNumber<number>;
            largestMm: z.ZodMiniNumber<number>;
            places: z.ZodMiniNumber<number>;
        }, z.core.$strict>>;
        isEstimate: z.ZodMiniBoolean<boolean>;
    }, z.core.$strict>>;
    layers: z.ZodMiniArray<z.ZodMiniObject<{
        format: z.ZodMiniLiteral<"pmtiles">;
        encoding: z.ZodMiniEnum<{
            jpeg: "jpeg";
            mvt: "mvt";
            png: "png";
            "terrarium-png": "terrarium-png";
            webp: "webp";
        }>;
        path: z.ZodMiniString<string>;
        bytes: z.ZodMiniNumber<number>;
        fileSha256: z.ZodMiniString<string>;
        contentHash: z.ZodMiniString<string>;
        tileSizePx: z.ZodMiniNullable<z.ZodMiniUnion<readonly [
            z.ZodMiniLiteral<256>,
            z.ZodMiniLiteral<512>
        ]>>;
        tileCount: z.ZodMiniNumber<number>;
        sourceCellMm: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
        vectorLayers: z.ZodMiniArray<z.ZodMiniString<string>>;
        demStepInv: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
        noDataFilled: z.ZodMiniBoolean<boolean>;
        verticalErrorMm: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
        acquiredOn: z.ZodMiniNullable<z.ZodMiniString<string>>;
        minZoom: z.ZodMiniNumber<number>;
        maxZoom: z.ZodMiniNumber<number>;
        key: z.ZodMiniEnum<{
            basemap: "basemap";
            contours: "contours";
            elevation: "elevation";
            imagery: "imagery";
            objects: "objects";
            surface: "surface";
        }>;
    }, z.core.$strict>>;
    analysisGrid: z.ZodMiniNullable<z.ZodMiniObject<{
        layers: z.ZodMiniArray<z.ZodMiniObject<{
            key: z.ZodMiniEnum<{
                canopy: "canopy";
                elevation: "elevation";
                landcover: "landcover";
                surface: "surface";
            }>;
            format: z.ZodMiniLiteral<"gridstore">;
            file: z.ZodMiniEnum<{
                "canopy.tgs": "canopy.tgs";
                "elevation.tgs": "elevation.tgs";
                "landcover.tgs": "landcover.tgs";
                "surface.tgs": "surface.tgs";
            }>;
            bytes: z.ZodMiniNumber<number>;
            contentHash: z.ZodMiniString<string>;
            nativeLevel: z.ZodMiniNumber<number>;
            planes: z.ZodMiniArray<z.ZodMiniEnum<{
                max: "max";
                value: "value";
            }>>;
            sourceIxs: z.ZodMiniArray<z.ZodMiniNumber<number>>;
            verticalErrorMm: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
            acquiredOn: z.ZodMiniNullable<z.ZodMiniString<string>>;
            saturatedCells: z.ZodMiniNumber<number>;
        }, z.core.$strict>>;
        surfaceClasses: z.ZodMiniArray<z.ZodMiniObject<{
            code: z.ZodMiniNumber<number>;
            key: z.ZodMiniString<string>;
            label: z.ZodMiniString<string>;
        }, z.core.$strict>>;
        quantisation: z.ZodMiniLiteral<"floor(m*100+0.5)">;
        frame: z.ZodMiniObject<{
            utmZone: z.ZodMiniNumber<number>;
            hemisphere: z.ZodMiniEnum<{
                N: "N";
                S: "S";
            }>;
            originEastingMm: z.ZodMiniNumber<number>;
            originNorthingMm: z.ZodMiniNumber<number>;
            cols: z.ZodMiniNumber<number>;
            rows: z.ZodMiniNumber<number>;
            levelCount: z.ZodMiniNumber<number>;
            frameHash: z.ZodMiniString<string>;
            cellMm: z.ZodMiniLiteral<125 | 250 | 500 | 1000 | 2000 | 4000 | 8000 | 16000 | 32000 | 64000>;
        }, z.core.$strict>;
        objects: z.ZodMiniNullable<z.ZodMiniObject<{
            withHeight: z.ZodMiniNumber<number>;
            withFloors: z.ZodMiniNumber<number>;
            withTypical: z.ZodMiniNumber<number>;
            floorMm: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
            typicalMm: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
        }, z.core.$strict>>;
    }, z.core.$strict>>;
    originals: z.ZodMiniArray<z.ZodMiniObject<{
        sourceIx: z.ZodMiniNumber<number>;
        name: z.ZodMiniString<string>;
        path: z.ZodMiniString<string>;
        bytes: z.ZodMiniNumber<number>;
        sha256: z.ZodMiniString<string>;
        said: z.ZodMiniNullable<z.ZodMiniObject<{
            crs: z.ZodMiniNullable<z.ZodMiniString<string>>;
            verticalDatum: z.ZodMiniNullable<z.ZodMiniString<string>>;
            layers: z.ZodMiniOptional<z.ZodMiniArray<z.ZodMiniObject<{
                name: z.ZodMiniString<string>;
                shapes: z.ZodMiniNullable<z.ZodMiniEnum<{
                    building: "building";
                    height: "height";
                    path: "path";
                    peak: "peak";
                    place: "place";
                    road: "road";
                    water: "water";
                    waterway: "waterway";
                    wood: "wood";
                }>>;
            }, z.core.$strict>>>;
            shapes: z.ZodMiniNullable<z.ZodMiniEnum<{
                building: "building";
                height: "height";
                path: "path";
                peak: "peak";
                place: "place";
                road: "road";
                water: "water";
                waterway: "waterway";
                wood: "wood";
            }>>;
        }, z.core.$strict>>;
    }, z.core.$strict>>;
    joinedFrom: z.ZodMiniArray<z.ZodMiniObject<{
        id: z.ZodMiniString<string>;
        name: z.ZodMiniString<string>;
        contentHash: z.ZodMiniString<string>;
    }, z.core.$strict>>;
    area: z.ZodMiniNullable<z.ZodMiniObject<{
        id: z.ZodMiniString<string>;
        name: z.ZodMiniString<string>;
        part: z.ZodMiniNumber<number>;
        parts: z.ZodMiniNumber<number>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export type PackSort = 'recent' | 'name';
export type PackStatus = 'ok' | 'missing' | 'invalid' | 'newer_schema';
export interface PackSummary {
    readonly item: ItemId;
    readonly uid: string | null;
    readonly name: string;
    readonly contentHash: string | null;
    readonly utmZone: number | null;
    readonly finestCellMm: number | null;
    readonly verticalDatum: string | null;
    readonly licence: string | null;
    readonly bytes: number;
    readonly extent: ExtentE7 | null;
    readonly isOverview: boolean;
    readonly status: PackStatus;
    readonly modifiedAtMs: number;
}
export type PaperId = (typeof PRINT_PAPERS)[number];
export interface PaperRect {
    readonly xUm: number;
    readonly yUm: number;
    readonly widthUm: number;
    readonly heightUm: number;
}
export type PaperTurn = (typeof PRINT_TURNS)[number];
export declare const PerfBudget: z.ZodMiniObject<{
    id: z.ZodMiniString<string>;
    fixture: z.ZodMiniString<string>;
    metric: z.ZodMiniString<string>;
    stat: z.ZodMiniEnum<{
        max: "max";
        min: "min";
        p50: "p50";
        p95: "p95";
        p99: "p99";
        value: "value";
    }>;
    budget: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
    unit: z.ZodMiniString<string>;
    gate: z.ZodMiniEnum<{
        "ci-ratio": "ci-ratio";
        counter: "counter";
        "ref-machine": "ref-machine";
    }>;
    compare: z.ZodMiniEnum<{
        eq: "eq";
        max: "max";
        min: "min";
    }>;
    regress: z.ZodMiniDefault<z.ZodMiniNumber<number>>;
    since: z.ZodMiniString<string>;
    patterns: z.ZodMiniDefault<z.ZodMiniArray<z.ZodMiniString<string>>>;
    basis: z.ZodMiniEnum<{
        arithmetic: "arithmetic";
        estimate: "estimate";
        fact: "fact";
    }>;
}, z.core.$strict>;
export type PerfBudget = z.infer<typeof PerfBudget>;
export type PlacedSheet = MapSheet['placed'];
export interface PolygonMeasures {
    readonly areaM2: number;
    readonly perimeterM: number;
    readonly selfIntersecting: boolean;
}
export type PrintScale = (typeof PRINT_SCALES)[number];
export declare const PrintSettings: z.ZodMiniObject<{
    kind: z.ZodMiniLiteral<"map-print">;
    schemaVersion: z.ZodMiniLiteral<1>;
    paper: z.ZodMiniEnum<{
        a3: "a3";
        a4: "a4";
    }>;
    turn: z.ZodMiniEnum<{
        tall: "tall";
        wide: "wide";
    }>;
    scale: z.ZodMiniLiteral<5000 | 10000 | 25000 | 50000 | 100000 | 250000>;
    across: z.ZodMiniNumber<number>;
    down: z.ZodMiniNumber<number>;
    centre: z.ZodMiniObject<{
        latE8: z.ZodMiniNumber<number>;
        lonE8: z.ZodMiniNumber<number>;
    }, z.core.$strict>;
    title: z.ZodMiniString<string>;
    drawings: z.ZodMiniBoolean<boolean>;
    lighterHills: z.ZodMiniBoolean<boolean>;
    signs: z.ZodMiniBoolean<boolean>;
}, z.core.$strict>;
export type PrintSettings = z.infer<typeof PrintSettings>;
export interface Project {
    readonly head: ProjectHead;
    readonly entries: readonly ProjectEntry[];
    readonly map: ProjectMap | null;
    readonly drawings: ProjectDrawings | null;
    readonly groups: ProjectGroups | null;
    readonly terrain: ProjectTerrain | null;
    readonly studio: ProjectStudio | null;
    readonly sheets: ProjectSheets | null;
}
export type ProjectDrawings = z.infer<typeof ProjectDrawingsV2>;
export declare const ProjectDrawingsV2: z.ZodMiniObject<{
    kind: z.ZodMiniLiteral<"project-drawings">;
    schemaVersion: z.ZodMiniLiteral<2>;
    lastId: z.ZodMiniNumber<unknown>;
    drawings: z.ZodMiniArray<z.ZodMiniObject<{
        id: z.ZodMiniNumber<unknown>;
        kind: z.ZodMiniEnum<{
            area: "area";
            arrow: "arrow";
            bearing: "bearing";
            circle: "circle";
            closed: "closed";
            corridor: "corridor";
            distance: "distance";
            ellipse: "ellipse";
            "free-area": "free-area";
            freehand: "freehand";
            line: "line";
            marker: "marker";
            note: "note";
            rectangle: "rectangle";
            rings: "rings";
            sector: "sector";
            text: "text";
            "wide-arrow": "wide-arrow";
        }>;
        label: z.ZodMiniString<unknown>;
        labelStyle: z.ZodMiniObject<{
            sizePx: z.ZodMiniNumber<unknown>;
            isBold: z.ZodMiniBoolean<boolean>;
            isItalic: z.ZodMiniBoolean<boolean>;
            outline: z.ZodMiniEnum<{
                dark: "dark";
                light: "light";
                none: "none";
            }>;
            paint: z.ZodMiniNullable<z.ZodMiniEnum<{
                black: "black";
                blue: "blue";
                brown: "brown";
                green: "green";
                orange: "orange";
                red: "red";
                violet: "violet";
                white: "white";
                yellow: "yellow";
            }>>;
            place: z.ZodMiniEnum<{
                along: "along";
                end: "end";
                middle: "middle";
            }>;
            turnMilliDeg: z.ZodMiniNumber<unknown>;
        }, z.core.$strict>;
        paint: z.ZodMiniNullable<z.ZodMiniEnum<{
            black: "black";
            blue: "blue";
            brown: "brown";
            green: "green";
            orange: "orange";
            red: "red";
            violet: "violet";
            white: "white";
            yellow: "yellow";
        }>>;
        look: z.ZodMiniObject<{
            line: z.ZodMiniEnum<{
                arrows: "arrows";
                "dash-dot": "dash-dot";
                "dash-dot-dot": "dash-dot-dot";
                dashed: "dashed";
                dotted: "dotted";
                double: "double";
                solid: "solid";
                ticks: "ticks";
            }>;
            start: z.ZodMiniEnum<{
                arrow: "arrow";
                bar: "bar";
                dot: "dot";
                none: "none";
                "open-arrow": "open-arrow";
            }>;
            end: z.ZodMiniEnum<{
                arrow: "arrow";
                bar: "bar";
                dot: "dot";
                none: "none";
                "open-arrow": "open-arrow";
            }>;
            widthPx: z.ZodMiniNumber<unknown>;
            fill: z.ZodMiniEnum<{
                crossed: "crossed";
                dots: "dots";
                even: "even";
                none: "none";
                stripes: "stripes";
            }>;
            strengthPct: z.ZodMiniNumber<unknown>;
            hasPoints: z.ZodMiniBoolean<boolean>;
        }, z.core.$strict>;
        hasFigures: z.ZodMiniBoolean<boolean>;
        points: z.ZodMiniArray<z.ZodMiniNumber<unknown>>;
        branches: z.ZodMiniArray<z.ZodMiniArray<z.ZodMiniNumber<unknown>>>;
        shape: z.ZodMiniEnum<{
            curved: "curved";
            roads: "roads";
            straight: "straight";
        }>;
        bends: z.ZodMiniArray<z.ZodMiniObject<{
            a: z.ZodMiniArray<z.ZodMiniNumber<unknown>>;
            b: z.ZodMiniArray<z.ZodMiniNumber<unknown>>;
            via: z.ZodMiniArray<z.ZodMiniNumber<unknown>>;
        }, z.core.$strict>>;
        ways: z.ZodMiniArray<z.ZodMiniObject<{
            a: z.ZodMiniArray<z.ZodMiniNumber<unknown>>;
            b: z.ZodMiniArray<z.ZodMiniNumber<unknown>>;
            found: z.ZodMiniEnum<{
                "no-road": "no-road";
                road: "road";
                "too-long": "too-long";
            }>;
            points: z.ZodMiniArray<z.ZodMiniNumber<unknown>>;
        }, z.core.$strict>>;
        waysPack: z.ZodMiniNullable<z.ZodMiniString<string>>;
        box: z.ZodMiniNullable<z.ZodMiniObject<{
            lengthMm: z.ZodMiniNumber<unknown>;
            widthMm: z.ZodMiniNumber<unknown>;
            turnMilliDeg: z.ZodMiniNumber<unknown>;
        }, z.core.$strict>>;
        sector: z.ZodMiniNullable<z.ZodMiniObject<{
            fromMilliDeg: z.ZodMiniNumber<unknown>;
            toMilliDeg: z.ZodMiniNumber<unknown>;
            nearMm: z.ZodMiniNumber<unknown>;
            farMm: z.ZodMiniNumber<unknown>;
        }, z.core.$strict>>;
        strip: z.ZodMiniNullable<z.ZodMiniObject<{
            widthMm: z.ZodMiniNumber<unknown>;
            headMm: z.ZodMiniNullable<z.ZodMiniNumber<unknown>>;
        }, z.core.$strict>>;
        marker: z.ZodMiniNullable<z.ZodMiniObject<{
            icon: z.ZodMiniEnum<{
                cross: "cross";
                dot: "dot";
                flag: "flag";
                house: "house";
                number: "number";
                ring: "ring";
                star: "star";
                triangle: "triangle";
            }>;
            sizePx: z.ZodMiniNumber<unknown>;
            number: z.ZodMiniNumber<unknown>;
        }, z.core.$strict>>;
        rings: z.ZodMiniArray<z.ZodMiniObject<{
            radiusMm: z.ZodMiniNumber<unknown>;
            paint: z.ZodMiniNullable<z.ZodMiniEnum<{
                black: "black";
                blue: "blue";
                brown: "brown";
                green: "green";
                orange: "orange";
                red: "red";
                violet: "violet";
                white: "white";
                yellow: "yellow";
            }>>;
            label: z.ZodMiniString<unknown>;
        }, z.core.$strict>>;
        groupId: z.ZodMiniNullable<z.ZodMiniNumber<unknown>>;
        typeId: z.ZodMiniNullable<z.ZodMiniNumber<unknown>>;
        isLocked: z.ZodMiniBoolean<boolean>;
        isHidden: z.ZodMiniBoolean<boolean>;
    }, z.core.$strict>>;
    lastTypeId: z.ZodMiniNumber<unknown>;
    types: z.ZodMiniArray<z.ZodMiniObject<{
        id: z.ZodMiniNumber<unknown>;
        name: z.ZodMiniString<unknown>;
        meaning: z.ZodMiniString<unknown>;
        kind: z.ZodMiniEnum<{
            area: "area";
            arrow: "arrow";
            bearing: "bearing";
            circle: "circle";
            closed: "closed";
            corridor: "corridor";
            distance: "distance";
            ellipse: "ellipse";
            "free-area": "free-area";
            freehand: "freehand";
            line: "line";
            marker: "marker";
            note: "note";
            rectangle: "rectangle";
            rings: "rings";
            sector: "sector";
            text: "text";
            "wide-arrow": "wide-arrow";
        }>;
        look: z.ZodMiniObject<{
            line: z.ZodMiniEnum<{
                arrows: "arrows";
                "dash-dot": "dash-dot";
                "dash-dot-dot": "dash-dot-dot";
                dashed: "dashed";
                dotted: "dotted";
                double: "double";
                solid: "solid";
                ticks: "ticks";
            }>;
            start: z.ZodMiniEnum<{
                arrow: "arrow";
                bar: "bar";
                dot: "dot";
                none: "none";
                "open-arrow": "open-arrow";
            }>;
            end: z.ZodMiniEnum<{
                arrow: "arrow";
                bar: "bar";
                dot: "dot";
                none: "none";
                "open-arrow": "open-arrow";
            }>;
            widthPx: z.ZodMiniNumber<unknown>;
            fill: z.ZodMiniEnum<{
                crossed: "crossed";
                dots: "dots";
                even: "even";
                none: "none";
                stripes: "stripes";
            }>;
            strengthPct: z.ZodMiniNumber<unknown>;
            hasPoints: z.ZodMiniBoolean<boolean>;
        }, z.core.$strict>;
        paint: z.ZodMiniNullable<z.ZodMiniEnum<{
            black: "black";
            blue: "blue";
            brown: "brown";
            green: "green";
            orange: "orange";
            red: "red";
            violet: "violet";
            white: "white";
            yellow: "yellow";
        }>>;
        labelStyle: z.ZodMiniObject<{
            sizePx: z.ZodMiniNumber<unknown>;
            isBold: z.ZodMiniBoolean<boolean>;
            isItalic: z.ZodMiniBoolean<boolean>;
            outline: z.ZodMiniEnum<{
                dark: "dark";
                light: "light";
                none: "none";
            }>;
            paint: z.ZodMiniNullable<z.ZodMiniEnum<{
                black: "black";
                blue: "blue";
                brown: "brown";
                green: "green";
                orange: "orange";
                red: "red";
                violet: "violet";
                white: "white";
                yellow: "yellow";
            }>>;
            place: z.ZodMiniEnum<{
                along: "along";
                end: "end";
                middle: "middle";
            }>;
            turnMilliDeg: z.ZodMiniNumber<unknown>;
        }, z.core.$strict>;
        marker: z.ZodMiniNullable<z.ZodMiniObject<{
            icon: z.ZodMiniEnum<{
                cross: "cross";
                dot: "dot";
                flag: "flag";
                house: "house";
                number: "number";
                ring: "ring";
                star: "star";
                triangle: "triangle";
            }>;
            sizePx: z.ZodMiniNumber<unknown>;
        }, z.core.$strict>>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export interface ProjectEntry extends Pick<ProjectEntryFacts, 'path' | 'class' | 'items'> {
    readonly data: Uint8Array;
}
export type ProjectEntryFacts = z.infer<typeof EntryV1>;
export type ProjectGroups = z.infer<typeof ProjectGroupsV1>;
export declare const ProjectGroupsV1: z.ZodMiniObject<{
    kind: z.ZodMiniLiteral<"project-groups">;
    schemaVersion: z.ZodMiniLiteral<1>;
    lastId: z.ZodMiniNumber<unknown>;
    groups: z.ZodMiniArray<z.ZodMiniObject<{
        id: z.ZodMiniNumber<unknown>;
        name: z.ZodMiniString<unknown>;
        isHidden: z.ZodMiniBoolean<boolean>;
        isLocked: z.ZodMiniBoolean<boolean>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export type ProjectHead = Pick<ProjectManifest, 'uid' | 'name' | 'marking' | 'pack'>;
export type ProjectManifest = z.infer<typeof ProjectManifestV1>;
export declare const ProjectManifestV1: z.ZodMiniObject<{
    kind: z.ZodMiniLiteral<"project">;
    schemaVersion: z.ZodMiniLiteral<1>;
    uid: z.ZodMiniString<string>;
    name: z.ZodMiniString<unknown>;
    marking: z.ZodMiniString<unknown>;
    pack: z.ZodMiniNullable<z.ZodMiniObject<{
        id: z.ZodMiniString<string>;
        name: z.ZodMiniString<string>;
        contentHash: z.ZodMiniString<string>;
        patches: z.ZodMiniArray<z.ZodMiniString<string>>;
    }, z.core.$strict>>;
    entries: z.ZodMiniArray<z.ZodMiniObject<{
        path: z.ZodMiniString<string>;
        class: z.ZodMiniEnum<{
            content: "content";
            history: "history";
            map: "map";
        }>;
        items: z.ZodMiniNullable<z.ZodMiniNumber<unknown>>;
        bytes: z.ZodMiniNumber<unknown>;
        sha256: z.ZodMiniString<string>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export type ProjectMap = z.infer<typeof ProjectMapV1>;
export declare const ProjectMapV1: z.ZodMiniObject<{
    kind: z.ZodMiniLiteral<"project-map">;
    schemaVersion: z.ZodMiniLiteral<1>;
    description: z.ZodMiniString<unknown>;
    view: z.ZodMiniNullable<z.ZodMiniObject<{
        latE8: z.ZodMiniNumber<unknown>;
        lonE8: z.ZodMiniNumber<unknown>;
        zoomMilli: z.ZodMiniNumber<unknown>;
        bearingMilliDeg: z.ZodMiniNumber<unknown>;
        pitchMilliDeg: z.ZodMiniNumber<unknown>;
        is3d: z.ZodMiniBoolean<boolean>;
        heightScaleMilli: z.ZodMiniNumber<unknown>;
        centreHeightMm: z.ZodMiniNullable<z.ZodMiniNumber<unknown>>;
    }, z.core.$strict>>;
    lastViewId: z.ZodMiniNumber<unknown>;
    views: z.ZodMiniArray<z.ZodMiniObject<{
        id: z.ZodMiniNumber<unknown>;
        name: z.ZodMiniString<unknown>;
        view: z.ZodMiniObject<{
            latE8: z.ZodMiniNumber<unknown>;
            lonE8: z.ZodMiniNumber<unknown>;
            zoomMilli: z.ZodMiniNumber<unknown>;
            bearingMilliDeg: z.ZodMiniNumber<unknown>;
            pitchMilliDeg: z.ZodMiniNumber<unknown>;
            is3d: z.ZodMiniBoolean<boolean>;
            heightScaleMilli: z.ZodMiniNumber<unknown>;
            centreHeightMm: z.ZodMiniNullable<z.ZodMiniNumber<unknown>>;
        }, z.core.$strict>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export type ProjectSheets = z.infer<typeof ProjectSheetsV1>;
export declare const ProjectSheetsV1: z.ZodMiniObject<{
    kind: z.ZodMiniLiteral<"project-sheets">;
    schemaVersion: z.ZodMiniLiteral<1>;
    isShown: z.ZodMiniBoolean<boolean>;
    sheets: z.ZodMiniArray<z.ZodMiniObject<{
        sheetId: z.ZodMiniString<string>;
        sha256: z.ZodMiniString<string>;
        name: z.ZodMiniString<unknown>;
        isShown: z.ZodMiniBoolean<boolean>;
        strengthPct: z.ZodMiniNumber<unknown>;
        hidesMap: z.ZodMiniBoolean<boolean>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export type ProjectState = z.infer<typeof ProjectStateV1>;
export declare const ProjectStateV1: z.ZodMiniObject<{
    kind: z.ZodMiniLiteral<"project-state">;
    schemaVersion: z.ZodMiniLiteral<1>;
    savedAtMs: z.ZodMiniNumber<number>;
    name: z.ZodMiniNullable<z.ZodMiniString<unknown>>;
    manifest: z.ZodMiniString<string>;
}, z.core.$strict>;
export type ProjectStudio = z.infer<typeof ProjectStudioV2>;
export declare const ProjectStudioV2: z.ZodMiniObject<{
    kind: z.ZodMiniLiteral<"project-studio">;
    schemaVersion: z.ZodMiniLiteral<1 | 2>;
    lastId: z.ZodMiniNumber<unknown>;
    videos: z.ZodMiniArray<z.ZodMiniObject<{
        id: z.ZodMiniNumber<unknown>;
        name: z.ZodMiniString<unknown>;
        shape: z.ZodMiniEnum<{
            "four-three": "four-three";
            square: "square";
            wide: "wide";
        }>;
        lengthMs: z.ZodMiniNumber<unknown>;
        hasTitle: z.ZodMiniBoolean<boolean>;
        hasScale: z.ZodMiniBoolean<boolean>;
        view: z.ZodMiniObject<{
            latE8: z.ZodMiniNumber<unknown>;
            lonE8: z.ZodMiniNumber<unknown>;
            zoomMilli: z.ZodMiniNumber<unknown>;
            bearingMilliDeg: z.ZodMiniNumber<unknown>;
            pitchMilliDeg: z.ZodMiniNumber<unknown>;
            is3d: z.ZodMiniBoolean<boolean>;
            heightScaleMilli: z.ZodMiniNumber<unknown>;
            centreHeightMm: z.ZodMiniNullable<z.ZodMiniNumber<unknown>>;
        }, z.core.$strict>;
        words: z.ZodMiniArray<z.ZodMiniObject<{
            id: z.ZodMiniNumber<unknown>;
            text: z.ZodMiniString<unknown>;
            xMilli: z.ZodMiniNumber<unknown>;
            yMilli: z.ZodMiniNumber<unknown>;
            sizeMilli: z.ZodMiniNumber<unknown>;
        }, z.core.$strict>>;
        steps: z.ZodMiniArray<z.ZodMiniObject<{
            id: z.ZodMiniNumber<unknown>;
            thing: z.ZodMiniDiscriminatedUnion<[
                z.ZodMiniObject<{
                    of: z.ZodMiniLiteral<"drawing">;
                    id: z.ZodMiniNumber<unknown>;
                    part: z.ZodMiniEnum<{
                        all: "all";
                        fill: "fill";
                        label: "label";
                        line: "line";
                        ring: "ring";
                    }>;
                    ring: z.ZodMiniNullable<z.ZodMiniNumber<unknown>>;
                }, z.core.$strict>,
                z.ZodMiniObject<{
                    of: z.ZodMiniLiteral<"kept">;
                    id: z.ZodMiniNumber<unknown>;
                }, z.core.$strict>,
                z.ZodMiniObject<{
                    of: z.ZodMiniLiteral<"layer">;
                    layer: z.ZodMiniString<string>;
                }, z.core.$strict>,
                z.ZodMiniObject<{
                    of: z.ZodMiniLiteral<"view">;
                }, z.core.$strict>,
                z.ZodMiniObject<{
                    of: z.ZodMiniLiteral<"words">;
                    id: z.ZodMiniNumber<unknown>;
                }, z.core.$strict>
            ], "of">;
            kind: z.ZodMiniEnum<{
                appears: "appears";
                changes: "changes";
                leaves: "leaves";
            }>;
            startMs: z.ZodMiniNumber<unknown>;
            lengthMs: z.ZodMiniNumber<unknown>;
            pace: z.ZodMiniEnum<{
                eased: "eased";
                even: "even";
            }>;
            way: z.ZodMiniEnum<{
                along: "along";
                fade: "fade";
                grow: "grow";
                letters: "letters";
            }>;
            fromShare: z.ZodMiniNumber<unknown>;
            toShare: z.ZodMiniNumber<unknown>;
            isBackwards: z.ZodMiniBoolean<boolean>;
            hasRest: z.ZodMiniBoolean<boolean>;
            hasLength: z.ZodMiniBoolean<boolean>;
            change: z.ZodMiniNullable<z.ZodMiniObject<{
                paint: z.ZodMiniNullable<z.ZodMiniEnum<{
                    black: "black";
                    blue: "blue";
                    brown: "brown";
                    green: "green";
                    orange: "orange";
                    red: "red";
                    violet: "violet";
                    white: "white";
                    yellow: "yellow";
                }>>;
                line: z.ZodMiniNullable<z.ZodMiniEnum<{
                    arrows: "arrows";
                    "dash-dot": "dash-dot";
                    "dash-dot-dot": "dash-dot-dot";
                    dashed: "dashed";
                    dotted: "dotted";
                    double: "double";
                    solid: "solid";
                    ticks: "ticks";
                }>>;
                widthPx: z.ZodMiniNullable<z.ZodMiniNumber<unknown>>;
                fill: z.ZodMiniNullable<z.ZodMiniEnum<{
                    crossed: "crossed";
                    dots: "dots";
                    even: "even";
                    none: "none";
                    stripes: "stripes";
                }>>;
                strengthPct: z.ZodMiniNullable<z.ZodMiniNumber<unknown>>;
                text: z.ZodMiniNullable<z.ZodMiniString<unknown>>;
                sizePx: z.ZodMiniNullable<z.ZodMiniNumber<unknown>>;
                radiusMm: z.ZodMiniNullable<z.ZodMiniNumber<unknown>>;
                place: z.ZodMiniNullable<z.ZodMiniArray<z.ZodMiniNumber<unknown>>>;
                targetMm: z.ZodMiniOptional<z.ZodMiniNullable<z.ZodMiniNumber<unknown>>>;
            }, z.core.$strict>>;
            view: z.ZodMiniNullable<z.ZodMiniObject<{
                latE8: z.ZodMiniNumber<unknown>;
                lonE8: z.ZodMiniNumber<unknown>;
                zoomMilli: z.ZodMiniNumber<unknown>;
                bearingMilliDeg: z.ZodMiniNumber<unknown>;
                pitchMilliDeg: z.ZodMiniNumber<unknown>;
                is3d: z.ZodMiniBoolean<boolean>;
                heightScaleMilli: z.ZodMiniNumber<unknown>;
                centreHeightMm: z.ZodMiniNullable<z.ZodMiniNumber<unknown>>;
            }, z.core.$strict>>;
            follows: z.ZodMiniNullable<z.ZodMiniNumber<unknown>>;
        }, z.core.$strict>>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export type ProjectTerrain = z.infer<typeof ProjectTerrainV2>;
export declare const ProjectTerrainV2: z.ZodMiniObject<{
    kind: z.ZodMiniLiteral<"project-terrain">;
    schemaVersion: z.ZodMiniLiteral<2>;
    lastId: z.ZodMiniNumber<unknown>;
    kept: z.ZodMiniArray<z.ZodMiniObject<{
        id: z.ZodMiniNumber<unknown>;
        kind: z.ZodMiniEnum<{
            profile: "profile";
            sight: "sight";
            view: "view";
        }>;
        number: z.ZodMiniNumber<unknown>;
        label: z.ZodMiniString<unknown>;
        nameA: z.ZodMiniString<unknown>;
        nameB: z.ZodMiniString<unknown>;
        a: z.ZodMiniArray<z.ZodMiniNumber<unknown>>;
        b: z.ZodMiniNullable<z.ZodMiniArray<z.ZodMiniNumber<unknown>>>;
        observerMm: z.ZodMiniNumber<unknown>;
        targetMm: z.ZodMiniNumber<unknown>;
        radiusM: z.ZodMiniNumber<unknown>;
        groupId: z.ZodMiniNullable<z.ZodMiniNumber<unknown>>;
        isHidden: z.ZodMiniBoolean<boolean>;
        answer: z.ZodMiniNullable<z.ZodMiniObject<{
            pack: z.ZodMiniString<string>;
            patches: z.ZodMiniArray<z.ZodMiniString<string>>;
            blockMode: z.ZodMiniEnum<{
                bare: "bare";
                structures: "structures";
                surface: "surface";
            }>;
            isCurved: z.ZodMiniBoolean<boolean>;
            sees: z.ZodMiniNullable<z.ZodMiniEnum<{
                hidden: "hidden";
                "marginal-hidden": "marginal-hidden";
                "marginal-visible": "marginal-visible";
                unknown: "unknown";
                visible: "visible";
            }>>;
            lowestMm: z.ZodMiniNullable<z.ZodMiniNumber<unknown>>;
            highestMm: z.ZodMiniNullable<z.ZodMiniNumber<unknown>>;
            seenMilli: z.ZodMiniNullable<z.ZodMiniNumber<unknown>>;
        }, z.core.$strict>>;
    }, z.core.$strict>>;
    overview: z.ZodMiniNullable<z.ZodMiniDiscriminatedUnion<[
        z.ZodMiniObject<{
            kind: z.ZodMiniLiteral<"several">;
            ids: z.ZodMiniArray<z.ZodMiniNumber<unknown>>;
        }, z.core.$strict>,
        z.ZodMiniObject<{
            kind: z.ZodMiniLiteral<"along">;
            line: z.ZodMiniNumber<unknown>;
            path: z.ZodMiniNumber<unknown>;
            isWhole: z.ZodMiniBoolean<boolean>;
            partE6: z.ZodMiniNumber<unknown>;
        }, z.core.$strict>
    ], "kind">>;
    seenFrom: z.ZodMiniNullable<z.ZodMiniObject<{
        line: z.ZodMiniNumber<unknown>;
        path: z.ZodMiniNumber<unknown>;
        place: z.ZodMiniArray<z.ZodMiniNumber<unknown>>;
        keptId: z.ZodMiniNullable<z.ZodMiniNumber<unknown>>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export declare const REFERENCE_SYSTEMS: Readonly<Record<ReferenceSystemId, ReferenceSystem>>;
export interface ReferenceSystem {
    readonly name: string;
    readonly datum: DatumId;
    readonly transformationEpsg: number | null;
    readonly accuracyM: number;
    readonly grid: SheetGrid;
}
export type ReferenceSystemId = 'wgs84-mgrs' | 'ed50-mgrs' | 'ggrs87-tm87';
export type Result<T, E> = {
    readonly ok: true;
    readonly value: T;
} | {
    readonly ok: false;
    readonly error: E;
};
export declare const SHARED_UM = 20000;
export declare const SHEET_FORMATS: readonly [
    'pdf',
    'png',
    'jpeg',
    'tiff',
    'bmp',
    'webp',
    'tiles'
];
export declare const SHEET_GRIDS: readonly [
    'wgs84-utm',
    'ed50-utm',
    'ggrs87-tm87',
    'wgs84-geo',
    'pack-frame'
];
export declare const SHEET_MAX_PX = 65536;
export declare const SHEET_PAPERS: readonly [
    'flat',
    'angled',
    'bent'
];
export declare const SIDE_PANEL_IDS: readonly [
    'drawings',
    'layers',
    'pack',
    'views'
];
export declare const SLOPE_BAND_EDGES_V1: readonly number[];
export type SavedDrawing = ProjectDrawings['drawings'][number];
export type SavedDrawingType = ProjectDrawings['types'][number];
export type SavedKept = ProjectTerrain['kept'][number];
export type SavedMapView = z.infer<typeof MapViewV1>;
export type SavedSheetPoint = z.infer<typeof PointV1>;
export type SavedStep = SavedVideo['steps'][number];
export type SavedVideo = ProjectStudio['videos'][number];
export declare const SettingDefaults: {
    readonly 'ui.locale': 'en';
    readonly 'ui.look': 'dark';
    readonly 'dev.overlay.visible': false;
    readonly 'window.bounds': {
        readonly x: 0;
        readonly y: 0;
        readonly width: 1440;
        readonly height: 900;
        readonly maximised: true;
    };
    readonly 'library.lastPack': null;
    readonly 'map.layers.visible': {};
    readonly 'map.layers.hiddenSections': [
    ];
    readonly 'ui.sidePanel': {
        readonly panel: 'drawings';
        readonly isOpen: true;
        readonly widthPx: null;
        readonly folded: [
        ];
    };
    readonly 'map.reference.system': 'wgs84-mgrs';
    readonly 'map.mgrs.digits': 5;
    readonly 'map.bearing.reference': 'grid';
    readonly 'map.rings.radiiM': [
        300,
        600
    ];
    readonly 'map.relief.times': 1;
    readonly 'map.packs.hidden': [
    ];
    readonly 'map.relief.objects': true;
    readonly 'map.strengths': {
        readonly slopes: 60;
        readonly viewshed: 60;
        readonly imagery: 100;
    };
    readonly 'keys.singleLetters': true;
    readonly 'keys.onButtons': true;
    readonly 'keys.own': {};
    readonly 'terrain.kernelSet': 'auto';
    readonly 'terrain.memoryClass': 'auto';
    readonly 'analysis.heights': {
        readonly observerMm: 2000;
        readonly targetMm: 1000;
    };
    readonly 'analysis.viewshed': {
        readonly radiusM: 800;
        readonly showDeadGround: true;
        readonly blockMode: 'surface';
    };
    readonly 'analysis.curvature': true;
    readonly 'analysis.exactCells': false;
    readonly 'diagnostics.captureKernelFaults': false;
};
export type SettingKey = keyof typeof SettingSchemas;
export declare const SettingSchemas: {
    readonly 'ui.locale': z.ZodMiniEnum<{
        el: "el";
        en: "en";
    }>;
    readonly 'ui.look': z.ZodMiniEnum<{
        dark: "dark";
        day: "day";
        night: "night";
    }>;
    readonly 'dev.overlay.visible': z.ZodMiniBoolean<boolean>;
    readonly 'window.bounds': z.ZodMiniObject<{
        x: z.ZodMiniNumber<number>;
        y: z.ZodMiniNumber<number>;
        width: z.ZodMiniNumber<number>;
        height: z.ZodMiniNumber<number>;
        maximised: z.ZodMiniBoolean<boolean>;
    }, z.core.$strict>;
    readonly 'library.lastPack': z.ZodMiniNullable<z.ZodMiniObject<{
        uid: z.ZodMiniString<string>;
        contentHash: z.ZodMiniString<string>;
    }, z.core.$strict>>;
    readonly 'map.layers.visible': z.ZodMiniRecord<z.ZodMiniEnum<{
        analysis: "analysis";
        buildings: "buildings";
        contours: "contours";
        hillshade: "hillshade";
        imagery: "imagery";
        labels: "labels";
        landcover: "landcover";
        measure: "measure";
        "mgrs-grid": "mgrs-grid";
        "range-rings": "range-rings";
        roads: "roads";
        water: "water";
    }> & z.core.$partial, z.ZodMiniBoolean<boolean>>;
    readonly 'map.layers.hiddenSections': z.ZodMiniArray<z.ZodMiniEnum<{
        drawings: "drawings";
        ground: "ground";
        names: "names";
        ways: "ways";
    }>>;
    readonly 'ui.sidePanel': z.ZodMiniObject<{
        panel: z.ZodMiniEnum<{
            drawings: "drawings";
            layers: "layers";
            pack: "pack";
            views: "views";
        }>;
        isOpen: z.ZodMiniBoolean<boolean>;
        widthPx: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
        folded: z.ZodMiniArray<z.ZodMiniString<string>>;
    }, z.core.$strict>;
    readonly 'map.reference.system': z.ZodMiniEnum<{
        "ed50-mgrs": "ed50-mgrs";
        "ggrs87-tm87": "ggrs87-tm87";
        "wgs84-mgrs": "wgs84-mgrs";
    }>;
    readonly 'map.mgrs.digits': z.ZodMiniUnion<readonly [
        z.ZodMiniLiteral<3>,
        z.ZodMiniLiteral<4>,
        z.ZodMiniLiteral<5>
    ]>;
    readonly 'map.bearing.reference': z.ZodMiniEnum<{
        grid: "grid";
        magnetic: "magnetic";
        true: "true";
    }>;
    readonly 'map.rings.radiiM': z.ZodMiniArray<z.ZodMiniNumber<number>>;
    readonly 'map.relief.times': z.ZodMiniUnion<readonly [
        z.ZodMiniLiteral<1>,
        z.ZodMiniLiteral<2>,
        z.ZodMiniLiteral<3>
    ]>;
    readonly 'map.packs.hidden': z.ZodMiniArray<z.ZodMiniString<string>>;
    readonly 'map.relief.objects': z.ZodMiniBoolean<boolean>;
    readonly 'map.strengths': z.ZodMiniObject<{
        slopes: z.ZodMiniNumber<number>;
        viewshed: z.ZodMiniNumber<number>;
        imagery: z.ZodMiniNumber<number>;
    }, z.core.$strict>;
    readonly 'keys.singleLetters': z.ZodMiniBoolean<boolean>;
    readonly 'keys.onButtons': z.ZodMiniBoolean<boolean>;
    readonly 'keys.own': z.ZodMiniRecord<z.ZodMiniString<string>, z.ZodMiniString<string>>;
    readonly 'terrain.kernelSet': z.ZodMiniEnum<{
        auto: "auto";
        ts: "ts";
        wasm: "wasm";
    }>;
    readonly 'terrain.memoryClass': z.ZodMiniEnum<{
        auto: "auto";
        large: "large";
        small: "small";
        target: "target";
    }>;
    readonly 'analysis.heights': z.ZodMiniObject<{
        observerMm: z.ZodMiniNumber<number>;
        targetMm: z.ZodMiniNumber<number>;
    }, z.core.$strict>;
    readonly 'analysis.viewshed': z.ZodMiniObject<{
        radiusM: z.ZodMiniNumber<number>;
        showDeadGround: z.ZodMiniBoolean<boolean>;
        blockMode: z.ZodMiniEnum<{
            bare: "bare";
            structures: "structures";
            surface: "surface";
        }>;
    }, z.core.$strict>;
    readonly 'analysis.curvature': z.ZodMiniBoolean<boolean>;
    readonly 'analysis.exactCells': z.ZodMiniBoolean<boolean>;
    readonly 'diagnostics.captureKernelFaults': z.ZodMiniBoolean<boolean>;
};
export type SettingValue<K extends SettingKey> = z.infer<(typeof SettingSchemas)[K]>;
export interface Settings {
    get<K extends SettingKey>(key: K): Promise<Result<SettingValue<K>, SettingsError>>;
    set<K extends SettingKey>(key: K, value: SettingValue<K>): Promise<Result<void, SettingsError>>;
    subscribe(listener: (key: SettingKey) => void): () => void;
}
export type SettingsError = DataError;
export declare const Sha256Hex: z.ZodMiniString<string>;
export interface Sheet {
    readonly number: number;
    readonly ground: GridRectMm;
    readonly north: number | null;
    readonly east: number | null;
    readonly south: number | null;
    readonly west: number | null;
}
export interface SheetFormat {
    readonly widthUm: number;
    readonly heightUm: number;
    readonly map: PaperRect;
}
export interface SheetGrid {
    readonly id: SheetGridId;
    readonly utmZone: UtmZone | null;
    readonly accuracyMm: number;
}
export type SheetGridId = 'wgs84-geo' | 'wgs84-utm' | 'ed50-utm' | 'ggrs87-tm87' | 'pack-frame';
export interface SheetLine {
    readonly valueM: number;
    readonly atUm: number;
    readonly isMajor: boolean;
}
export interface SheetPlan {
    readonly format: SheetFormat;
    readonly scale: PrintScale;
    readonly across: number;
    readonly down: number;
}
export type ShownSheet = ProjectSheets['sheets'][number];
export type SidePanelId = (typeof SIDE_PANEL_IDS)[number];
export declare const SpikeReport: z.ZodMiniObject<{
    kind: z.ZodMiniLiteral<"spike-report">;
    schemaVersion: z.ZodMiniLiteral<1>;
    system: z.ZodMiniEnum<{
        linux: "linux";
        win32: "win32";
    }>;
    commit: z.ZodMiniString<string>;
    runtime: z.ZodMiniObject<{
        electron: z.ZodMiniString<string>;
        chromium: z.ZodMiniString<string>;
        node: z.ZodMiniString<string>;
        v8: z.ZodMiniString<string>;
        sqlite: z.ZodMiniString<string>;
    }, z.core.$strict>;
    spikes: z.ZodMiniArray<z.ZodMiniObject<{
        id: z.ZodMiniString<string>;
        title: z.ZodMiniString<string>;
        outcome: z.ZodMiniEnum<{
            fail: "fail";
            "fallback-taken": "fallback-taken";
            "not-run": "not-run";
            pass: "pass";
        }>;
        measured: z.ZodMiniRecord<z.ZodMiniString<string>, z.ZodMiniUnion<readonly [
            z.ZodMiniNumber<number>,
            z.ZodMiniBoolean<boolean>,
            z.ZodMiniString<string>
        ]>>;
        note: z.ZodMiniString<string>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export type SpikeReport = z.infer<typeof SpikeReport>;
export type StepPace = 'even' | 'eased';
export interface StepTime {
    readonly startMs: number;
    readonly lengthMs: number;
    readonly pace: StepPace;
}
export declare const TERRAIN_PATCH_MAX_BYTES = 65536;
export type TerrainPatch = z.infer<typeof TerrainPatchV1>;
export declare const TerrainPatchV1: z.ZodMiniObject<{
    kind: z.ZodMiniLiteral<"terrain-patch">;
    schemaVersion: z.ZodMiniLiteral<1>;
    patchId: z.ZodMiniString<string>;
    packId: z.ZodMiniString<string>;
    frameHash: z.ZodMiniString<string>;
    name: z.ZodMiniString<string>;
    source: z.ZodMiniObject<{
        id: z.ZodMiniString<string>;
        title: z.ZodMiniString<string>;
        role: z.ZodMiniEnum<{
            elevation: "elevation";
            imagery: "imagery";
            vector: "vector";
        }>;
        licence: z.ZodMiniString<string>;
        attribution: z.ZodMiniString<string>;
        acquiredOn: z.ZodMiniNullable<z.ZodMiniString<string>>;
        fileSha256: z.ZodMiniString<string>;
        verticalErrorMm: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
        verticalErrorBasis: z.ZodMiniNullable<z.ZodMiniEnum<{
            "declared-by-user": "declared-by-user";
            "le90-converted": "le90-converted";
            rmse: "rmse";
        }>>;
        nativeCellMm: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
    }, z.core.$strict>;
    madeFrom: z.ZodMiniObject<{
        crs: z.ZodMiniString<string>;
        verticalDatum: z.ZodMiniNullable<z.ZodMiniString<string>>;
        files: z.ZodMiniNumber<number>;
    }, z.core.$strict>;
    verticalDatum: z.ZodMiniString<string>;
    footprint: z.ZodMiniObject<{
        col0: z.ZodMiniNumber<number>;
        row0: z.ZodMiniNumber<number>;
        cols: z.ZodMiniNumber<number>;
        rows: z.ZodMiniNumber<number>;
    }, z.core.$strict>;
    layers: z.ZodMiniArray<z.ZodMiniObject<{
        key: z.ZodMiniEnum<{
            canopy: "canopy";
            elevation: "elevation";
            landcover: "landcover";
            surface: "surface";
        }>;
        format: z.ZodMiniLiteral<"gridstore">;
        file: z.ZodMiniEnum<{
            "canopy.tgs": "canopy.tgs";
            "elevation.tgs": "elevation.tgs";
            "landcover.tgs": "landcover.tgs";
            "surface.tgs": "surface.tgs";
        }>;
        bytes: z.ZodMiniNumber<number>;
        contentHash: z.ZodMiniString<string>;
        nativeLevel: z.ZodMiniNumber<number>;
        planes: z.ZodMiniArray<z.ZodMiniEnum<{
            max: "max";
            value: "value";
        }>>;
        sourceIxs: z.ZodMiniArray<z.ZodMiniNumber<number>>;
        verticalErrorMm: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
        acquiredOn: z.ZodMiniNullable<z.ZodMiniString<string>>;
        saturatedCells: z.ZodMiniNumber<number>;
    }, z.core.$strict>>;
    contentHash: z.ZodMiniString<string>;
    seam: z.ZodMiniObject<{
        samples: z.ZodMiniNumber<number>;
        meanOffsetMm: z.ZodMiniNumber<number>;
        rmsOffsetMm: z.ZodMiniNumber<number>;
        p95AbsOffsetMm: z.ZodMiniNumber<number>;
        maxAbsOffsetMm: z.ZodMiniNumber<number>;
    }, z.core.$strict>;
    noDataCells: z.ZodMiniNumber<number>;
    terrainModelVersion: z.ZodMiniNumber<number>;
}, z.core.$strict>;
export declare const TerrainSourceV2: z.ZodMiniObject<{
    id: z.ZodMiniString<string>;
    title: z.ZodMiniString<string>;
    role: z.ZodMiniEnum<{
        elevation: "elevation";
        imagery: "imagery";
        vector: "vector";
    }>;
    licence: z.ZodMiniString<string>;
    attribution: z.ZodMiniString<string>;
    acquiredOn: z.ZodMiniNullable<z.ZodMiniString<string>>;
    fileSha256: z.ZodMiniString<string>;
    verticalErrorMm: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
    verticalErrorBasis: z.ZodMiniNullable<z.ZodMiniEnum<{
        "declared-by-user": "declared-by-user";
        "le90-converted": "le90-converted";
        rmse: "rmse";
    }>>;
    nativeCellMm: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
}, z.core.$strict>;
export declare const TerrainSourceV4: z.ZodMiniObject<{
    id: z.ZodMiniString<string>;
    title: z.ZodMiniString<string>;
    role: z.ZodMiniEnum<{
        elevation: "elevation";
        imagery: "imagery";
        vector: "vector";
    }>;
    licence: z.ZodMiniString<string>;
    acquiredOn: z.ZodMiniNullable<z.ZodMiniString<string>>;
    verticalErrorMm: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
    verticalErrorBasis: z.ZodMiniNullable<z.ZodMiniEnum<{
        "declared-by-user": "declared-by-user";
        "le90-converted": "le90-converted";
        rmse: "rmse";
    }>>;
    nativeCellMm: z.ZodMiniNullable<z.ZodMiniNumber<number>>;
    attribution: z.ZodMiniString<string>;
    fileSha256: z.ZodMiniString<string>;
    fileCount: z.ZodMiniNumber<number>;
    difference: z.ZodMiniNullable<z.ZodMiniObject<{
        rmsMm: z.ZodMiniNumber<number>;
        p95Mm: z.ZodMiniNumber<number>;
        largestMm: z.ZodMiniNumber<number>;
        places: z.ZodMiniNumber<number>;
    }, z.core.$strict>>;
    isEstimate: z.ZodMiniBoolean<boolean>;
}, z.core.$strict>;
export interface TimelineState<S extends TimelineStep> {
    readonly presence: number;
    readonly by: S | null;
    readonly changes: readonly BegunStep<S>[];
}
export interface TimelineStep extends StepTime {
    readonly kind: 'appears' | 'changes' | 'leaves';
}
export interface TmGrid {
    readonly ellipsoid: Ellipsoid;
    readonly scale: number;
    readonly falseEastingM: number;
}
export type TrueBearing = Brand<number, 'TrueBearing'>;
export declare const UTM_ED50: TmGrid;
export declare const UTM_WGS84: TmGrid;
export declare class UserError extends CodedError {
    readonly name: string;
}
export interface UtmPoint {
    readonly zone: UtmZone;
    readonly south: boolean;
    readonly eastingM: number;
    readonly northingM: number;
}
export type UtmZone = Brand<number, 'UtmZone'>;
export declare const VIDEO_MAX_MS = 3600000;
export declare const WHOLE_SHARE = 65536;
export interface WmmAnswer {
    readonly declination: Declination;
    readonly annualChange: Declination;
    readonly outsideValidity: boolean;
}
export declare const abs: (x: number) => number;
export declare function assertLittleEndian(): void;
export declare function assertNever(x: never): never;
export declare const bearingToMils: (b: GridBearing | TrueBearing | MagneticBearing) => number;
export declare const bearingToWholeDegrees: (b: GridBearing | TrueBearing | MagneticBearing) => number;
export declare function canonicalJson(value: unknown): Uint8Array;
export declare const catalogueSources: (sources: PackManifest['sources']) => PackDetail['sources'];
export declare const ceil: (x: number) => number;
export declare const cellsAtLevel: (cells: number, level: number) => number;
export declare const clz32: (x: number) => number;
export declare function compressTs(state: Uint32Array, data: Uint8Array, offset: number, nBlocks: number): void;
export declare function createSha256(compress?: CompressFn): Hasher;
export declare function datumFromWgs84(id: DatumId, latDeg: number, lonDeg: number, out: Float64Array): GeoStatus;
export declare const declinationFromDegrees: (degrees: number) => Declination;
export declare function err<E>(error: E): Result<never, E>;
export declare function errorFacts(error: unknown): ErrorFacts;
export declare function figureOf(valueM: number, isMgrs: boolean): LineFigure;
export declare const floor: (x: number) => number;
export declare const frameCountOf: (lengthMs: number, fps: number) => number;
export declare function frameExtentE7(f: PackFrame): Result<PackManifest['extentE7'], GeoError>;
export declare function frameGrid(f: PackFrame): Result<PackManifest['grid'], GeoError>;
export declare function frameHashOf(frame: GridFrame): string;
export declare const frameTimeMs: (index: number, fps: number) => number;
export declare function fromHex(hex: string): Result<Uint8Array, DataError>;
export declare const fround: (x: number) => number;
export declare function geodesicDirect(a: Geodetic, bearing: TrueBearing, distanceM: number): Result<Geodetic, GeoError>;
export declare function geodesicInverse(a: Geodetic, b: Geodetic): Result<GeodesicLine, GeoError>;
export declare function geodeticFromGrid(grid: SheetGrid, x: number, y: number, out: Float64Array, isSouth?: boolean): GeoStatus;
export declare function geodeticFromGridMm(f: PackFrame, xMm: number, yMm: number, out: Float64Array): GeoStatus;
export declare function geodeticFromUtm(u: UtmPoint): Result<Geodetic, GeoError>;
export declare function gridBearing(a: Geodetic, b: Geodetic): Result<GridBearing, GeoError>;
export declare function gridConvergenceAt(p: Geodetic, zone?: UtmZone): Result<GridConvergence, GeoError>;
export declare function gridFrameOf(frame: PackFrame, cellMm: (typeof GRID_CELL_LADDER_MM)[number]): GridFrame;
export declare function gridFromGeodetic(grid: SheetGrid, latDeg: number, lonDeg: number, out: Float64Array): GeoStatus;
export declare const gridFromTrue: (b: TrueBearing, c: GridConvergence) => GridBearing;
export declare function gridMmFromGeodetic(f: PackFrame, latDeg: number, lonDeg: number, out: Int32Array): GeoStatus;
export declare const gridSpacingM: (view: GridView, zoom: number) => number;
export declare const heldWhole: (value: number, least: number, most: number) => number;
export declare const imul: (a: number, b: number) => number;
export declare function levelCountOf(cols: number, rows: number): number;
export declare const magneticFromTrue: (b: TrueBearing, d: Declination) => MagneticBearing;
export declare const max: (...values: number[]) => number;
export declare const mgrsFromGeodetic: (p: Geodetic, digits: MgrsRef['digits']) => Result<MgrsRef, GeoError>;
export declare const mgrsGridLines: (view: GridView, zoom: number, out: MgrsGridBuffers) => MgrsGridCounts;
export declare function mgrsToText(ref: MgrsRef, spaced: boolean): string;
export declare const min: (...values: number[]) => number;
export declare function ok<T>(value: T): Result<T, never>;
export declare function outputMarking(ofProject: string): string | null;
export declare function packFieldsV4(manifest: PackManifest): PackFieldV4[];
export declare const packFrameOf: (m: Pick<PackManifest, 'frame'>) => PackFrame;
export declare function parseCoordinateText(text: string, grid: SheetGrid): Answer;
export declare function parseMapSheet(bytes: Uint8Array): Result<MapSheet, DataError>;
export declare function parseMgrs(text: string): Result<MgrsCell, MgrsParseError>;
export declare function parseOverviewManifest(bytes: Uint8Array): Result<OverviewManifest, DataError> | null;
export declare function parsePackManifest(bytes: Uint8Array): Result<PackManifest, DataError>;
export declare const parseProjectDrawings: (bytes: Uint8Array) => Result<ProjectDrawings, DataError>;
export declare const parseProjectGroups: (bytes: Uint8Array) => Result<ProjectGroups, DataError>;
export declare function parseProjectManifest(bytes: Uint8Array): Result<ProjectManifest, DataError>;
export declare const parseProjectMap: (bytes: Uint8Array) => Result<ProjectMap, DataError>;
export declare const parseProjectPrint: (bytes: Uint8Array) => Result<PrintSettings, DataError>;
export declare const parseProjectSheets: (bytes: Uint8Array) => Result<ProjectSheets, DataError>;
export declare function parseProjectState(bytes: Uint8Array): Result<ProjectState, DataError>;
export declare const parseProjectStudio: (bytes: Uint8Array) => Result<ProjectStudio, DataError>;
export declare const parseProjectTerrain: (bytes: Uint8Array) => Result<ProjectTerrain, DataError>;
export declare function parseReferenceText(text: string, system: ReferenceSystemId): Result<Pick<CoordinateText, 'position' | 'uncertaintyM'>, CoordError>;
export declare function parseTerrainPatch(bytes: Uint8Array): Result<TerrainPatch, DataError>;
export declare const placeOfSaved: ([latE8, lonE8]: readonly number[]) => Geodetic;
export declare function plannedGroundMm({ format, scale, across, down }: SheetPlan): {
    readonly widthMm: number;
    readonly heightMm: number;
};
export declare function polygonArea(ring: readonly Geodetic[]): Result<PolygonMeasures, GeoError>;
export declare const printGridSpacingM: (scale: PrintScale) => number;
export declare function projectDrawingsEntry(drawings: ProjectDrawings): ProjectEntry;
export declare function projectEntryFacts({ path, class: of, items, data, }: ProjectEntry): ProjectEntryFacts;
export declare function projectGroupsEntry(groups: ProjectGroups): ProjectEntry;
export declare function projectMapEntry(map: ProjectMap): ProjectEntry;
export declare const projectPrintEntry: (print: PrintSettings) => ProjectEntry;
export declare function projectSheetsEntry(sheets: ProjectSheets): ProjectEntry;
export declare function projectStudioEntry(studio: ProjectStudio): ProjectEntry;
export declare function projectTerrainEntry(terrain: ProjectTerrain): ProjectEntry;
export declare function readProject(files: ReadonlyMap<string, Uint8Array>): Result<Project, DataError>;
export declare function referenceGridLeg(system: ReferenceSystemId, a: Geodetic, b: Geodetic): Result<GridLeg, GeoError>;
export declare function referenceGridLines(id: ReferenceSystemId, view: GridView, zoom: number, out: MgrsGridBuffers): MgrsGridCounts;
export declare function referenceText(id: ReferenceSystemId, p: Geodetic, digits: MgrsRef['digits'], spaced?: boolean): Result<string, GeoError>;
export declare const round: (x: number) => number;
export declare function savedDrawingOf(fields: unknown): SavedDrawing | null;
export declare const savedPlace: ({ latDeg, lonDeg }: Geodetic) => [
    latE8: number,
    lonE8: number
];
export declare const savedText: (typed: string, most: number) => string;
export declare function savedTurn(deg: number): number;
export declare function scaleForOneSheet(area: GridRectMm, format: SheetFormat): PrintScale | null;
export declare function sha256(bytes: Uint8Array): Uint8Array;
export declare const sha256TsFactory: HasherFactory;
export declare function sheetFormat(paper: PaperId, turn: PaperTurn): SheetFormat;
export declare function sheetGrid(id: SheetGridId, utmZone?: UtmZone | null): SheetGrid;
export declare function sheetGridLines({ westMm, eastMm, southMm, northMm }: GridRectMm, scale: PrintScale): {
    readonly eastings: SheetLine[];
    readonly northings: SheetLine[];
};
export declare function sheetsFor(area: GridRectMm, format: SheetFormat, scale: PrintScale): SheetPlan | null;
export declare function sheetsOf(plan: SheetPlan, eastingMm: number, northingMm: number): Sheet[];
export declare const sign: (x: number) => number;
export declare const sqrt: (x: number) => number;
export declare function stepShareAt({ startMs, lengthMs, pace }: StepTime, atMs: number): number;
export declare function storedPackManifest(manifest: PackManifest): PackManifest | PackManifestAsV3;
export declare const studioVersionOf: (videos: readonly {
    readonly steps: readonly Pick<Step, 'thing' | 'change'>[];
}[]) => 1 | 2;
export declare function tileCountOf(frame: GridFrame): number;
export declare const tilesAtLevel: (cells: number, level: number) => number;
export declare function timelineStateAt<S extends TimelineStep>(steps: readonly S[], atMs: number): TimelineState<S>;
export declare function tmForward(lon0Deg: number, south: boolean, latDeg: number, lonDeg: number, out: Float64Array, grid?: TmGrid): GeoStatus;
export declare function tmInverse(lon0Deg: number, south: boolean, eastingM: number, northingM: number, out: Float64Array, grid?: TmGrid): GeoStatus;
export declare function toHex(bytes: Uint8Array): string;
export declare const trueBearingFromDegrees: (degrees: number) => TrueBearing;
export declare const trueFromGrid: (b: GridBearing, c: GridConvergence) => TrueBearing;
export declare const trueFromMagnetic: (b: MagneticBearing, d: Declination) => TrueBearing;
export declare const trunc: (x: number) => number;
export declare function utmFromGeodetic(p: Geodetic, zone?: UtmZone): Result<UtmPoint, GeoError>;
export declare function utmZone(zone: number): UtmZone;
export declare function utmZoneOf(p: Geodetic): Result<UtmZone, GeoError>;
export declare function wgs84FromDatum(id: DatumId, latDeg: number, lonDeg: number, out: Float64Array): GeoStatus;
export declare function withNamedGroups(entries: readonly ProjectEntry[]): readonly ProjectEntry[];
export declare function wmmDeclination(p: Geodetic, heightM: number, decimalYear: number): WmmAnswer;
export declare function writeProject(head: ProjectHead, entries: readonly ProjectEntry[]): ReadonlyMap<string, Uint8Array>;
export declare function writeProjectManifest({ uid, name, marking, pack }: ProjectHead, facts: readonly ProjectEntryFacts[]): Uint8Array;
export declare const zoneWord: (frame: Pick<GridFrame, 'utmZone' | 'hemisphere'>) => number;
```

## `@miltiadis/domain/det-math`

```ts
export type Bam16 = Brand<number, 'Bam16'>;
export declare const CURVATURE_DENOMINATOR = 89293918000;
export declare const abs: (x: number) => number;
export declare function asinh(x: number): number;
export declare function atan(x: number): number;
export declare function atan2(y: number, x: number): number;
export declare function atan2Bam32(y: number, x: number): number;
export declare function atanh(x: number): number;
export declare const bam16: (units: number) => Bam16;
export declare const bamDiff16: (a: Bam16, b: Bam16) => number;
export declare const bulgeMm: (dUm: number, k: number, n: number) => number;
export declare const ceil: (x: number) => number;
export declare const clampInt: (x: number, least: number, most: number) => number;
export declare const clz32: (x: number) => number;
export declare function cos(x: number): number;
export declare const cosQ15: (a: Bam16) => number;
export declare function cosh(x: number): number;
export declare const divCeil: (a: number, b: number) => number;
export declare const divFloor: (a: number, b: number) => number;
export declare function divRound(a: number, b: number): number;
export declare const dropMm: (dMm: number) => number;
export declare function dropUm(squareMm2: number): number;
export declare function exp(x: number): number;
export declare function expm1(x: number): number;
export declare const floor: (x: number) => number;
export declare const fround: (x: number) => number;
export declare const imul: (a: number, b: number) => number;
export declare const isqrt32: (n: number) => number;
export declare function isqrt53(n: number): number;
export declare function log(x: number): number;
export declare function log1p(x: number): number;
export declare const max: (...values: number[]) => number;
export declare const min: (...values: number[]) => number;
export declare const mulDivFloor: (a: number, b: number, c: number) => number;
export declare function mulQ16(a: number, b: number): number;
export declare function mulhi(a: number, b: number): number;
export declare const round: (x: number) => number;
export declare const sign: (x: number) => number;
export declare function sin(x: number): number;
export declare function sinCos(x: number, out: Float64Array): void;
export declare function sinQ15(a: Bam16): number;
export declare function sinh(x: number): number;
export declare const sqrt: (x: number) => number;
export declare function tan(x: number): number;
export declare const trunc: (x: number) => number;
```

## `@miltiadis/domain/exchange`

```ts
export declare const EXCHANGE_MAX_BYTES: number;
export type ExchangeFault = 'too-large' | 'encoding' | 'damaged' | 'doctype' | 'not-this-format' | 'other-system';
export interface MapFeature {
    readonly shape: 'point' | 'line' | 'area';
    readonly points: readonly PlaceE8[];
    readonly name: string;
    readonly note: string;
    readonly stroke: string | null;
    readonly fill: string | null;
    readonly own: Readonly<Record<string, unknown>> | null;
}
export interface MapFeatures {
    readonly features: readonly MapFeature[];
    readonly leftOut: readonly {
        readonly name: string;
        readonly why: 'picture' | 'link' | 'model' | 'no-place';
    }[];
    readonly hasHoles: boolean;
}
export interface MapFeaturesToWrite {
    readonly title: string;
    readonly marking: string;
    readonly features: readonly MapFeature[];
}
export interface PlaceE8 {
    readonly latE8: number;
    readonly lonE8: number;
}
export declare function readGeoJson(bytes: Uint8Array): Result<MapFeatures, ExchangeFault>;
export declare function readGpx(bytes: Uint8Array): Result<MapFeatures, ExchangeFault>;
export declare function readKml(bytes: Uint8Array): Result<MapFeatures, ExchangeFault>;
export declare function readMapFile(bytes: Uint8Array): Result<MapFeatures, ExchangeFault>;
export declare function writeGeoJson({ title, marking, features }: MapFeaturesToWrite): Uint8Array;
export declare function writeGpx({ title, marking, features }: MapFeaturesToWrite): Uint8Array;
export declare function writeKml({ title, marking, features }: MapFeaturesToWrite): Uint8Array;
```

## `@miltiadis/domain/georef`

```ts
export interface ControlPoint {
    readonly id: number;
    readonly sheet: Place;
    readonly grid: Place;
}
export type FitError = 'too-few-points' | 'points-in-line' | 'mirrored';
export declare const LEAST_POINTS: Readonly<Record<SheetModel, number>>;
export type Place = readonly [
    number,
    number
];
export type PlacedByPoints = Extract<PlacedSheet, {
    by: 'points';
}>;
export type PlacementError = FitError | 'outside-grid';
export interface PointCheck {
    readonly fit: SheetFit;
    readonly offM: readonly number[];
    readonly odd: {
        readonly id: number;
        readonly expected: Place;
    } | null;
}
export interface QgisPoint {
    readonly sheet: Place;
    readonly grid: Place;
    readonly isUsed: boolean;
}
export interface SheetFit {
    readonly model: SheetModel;
    readonly toGrid: (place: Place) => Place;
    readonly toSheet: (place: Place) => Place;
}
export type SheetModel = 'similarity' | 'affine' | 'projective' | 'poly2';
export interface SheetPlacement {
    readonly fit: SheetFit;
    readonly grid: SheetGrid;
    readonly isSouth: boolean | null;
    readonly points: readonly ControlPoint[];
    readonly check: PointCheck;
}
export declare function checkPoints(fit: SheetFit, points: readonly ControlPoint[]): PointCheck;
export declare function distanceBetween([ax, ay]: Place, [bx, by]: Place): number;
export declare function fitSheet(model: SheetModel, points: readonly ControlPoint[]): Result<SheetFit, FitError>;
export declare function groundPixelM({ toGrid }: SheetFit, place: Place): number;
export declare function modelOf(paper: PlacedByPoints['paper'], count: number): SheetModel;
export declare function placeSheet(placed: Pick<PlacedByPoints, 'grid' | 'utmZone' | 'paper' | 'points'>): Result<SheetPlacement, PlacementError>;
export declare function readQgisPoints(content: string): QgisPoints | null;
export declare function suggestCrossing(fit: SheetFit, points: readonly ControlPoint[], place: Place): Place | null;
export declare function writeQgisPoints({ points, epsg, size }: QgisPoints): string;
```

## `@miltiadis/domain/layout`

```ts
export declare const BLOCK_ENTRY: {
    readonly BYTES: 16;
    readonly ownerA: 0;
    readonly ownerB: 4;
    readonly pinsA: 8;
    readonly pinsB: 12;
};
export declare const CLASSIFY_PARAMS: {
    readonly BYTES: 24;
    readonly texels: 0;
    readonly count: 4;
    readonly out: 8;
    readonly result: 12;
    readonly targetMm: 16;
    readonly margins: 20;
};
export declare const CLASSIFY_RESULT: {
    readonly BYTES: 20;
    readonly seen: 0;
    readonly marginal: 4;
    readonly hidden: 8;
    readonly unknown: 12;
    readonly notComputed: 16;
};
export declare const COUNTERS: {
    readonly sha256Blocks: 0;
    readonly stackProbeReads: 1;
    readonly checksumWords: 2;
    readonly losRays: 8;
    readonly losSteps: 9;
    readonly losEarlyExits: 10;
    readonly r2Samples: 11;
    readonly r2Cells: 12;
    readonly r2HorizonUpdates: 13;
    readonly r3Rays: 14;
    readonly r3Steps: 15;
    readonly divisions: 16;
    readonly windowCells: 17;
    readonly cursorTileSwitches: 18;
    readonly tilesDecoded: 19;
    readonly decodeBytesIn: 20;
    readonly decodeBytesOut: 21;
    readonly slopeCells: 22;
    readonly unknownRays: 23;
    readonly virtualTiles: 24;
    readonly pyramidCells: 25;
    readonly kernelCalls: 26;
    readonly exposureCells: 27;
};
export declare const EXPOSURE_PARAMS: {
    readonly BYTES: 36;
    readonly views: 0;
    readonly viewCount: 4;
    readonly out: 8;
    readonly cols: 12;
    readonly rows: 16;
    readonly first: 20;
    readonly end: 24;
    readonly targetMm: 28;
    readonly margins: 32;
};
export declare const EXPOSURE_VIEW: {
    readonly BYTES: 20;
    readonly texels: 0;
    readonly cols: 4;
    readonly rows: 8;
    readonly col: 12;
    readonly row: 16;
};
export declare const FIXED_BYTES = 33554432;
export declare const HEADER: {
    readonly BYTES: 64;
    readonly magic: 0;
    readonly layoutVersion: 4;
    readonly layoutHash: 8;
    readonly abiVersion: 12;
    readonly workerCapacity: 16;
    readonly workerBlockBytes: 20;
    readonly workerBlocksOffset: 24;
    readonly memoryPages: 28;
    readonly tilePoolOffset: 32;
    readonly tilePoolBlocks: 36;
    readonly workHeapOffset: 40;
    readonly workHeapPages: 44;
    readonly attachCount: 48;
    readonly poolLock: 52;
    readonly wakeSeq: 56;
    readonly kernelSet: 60;
};
export declare const HEAP_EXTENT: {
    readonly BYTES: 16;
    readonly page: 0;
    readonly pages: 4;
    readonly owner: 8;
    readonly reserved: 12;
};
export declare const JOB_SLOT: {
    readonly BYTES: 256;
    readonly state: 0;
    readonly jobId: 4;
    readonly kind: 8;
    readonly priority: 9;
    readonly stream: 10;
    readonly flags: 11;
    readonly epoch: 12;
    readonly seq: 16;
    readonly paramsOffset: 20;
    readonly phaseCount: 24;
    readonly chunkCount: 28;
    readonly claim: 44;
    readonly unused: 48;
    readonly doneChunks: 52;
    readonly status: 56;
    readonly doneMask: 60;
    readonly reserved: 76;
};
export declare const LAYOUT_HASH = 3490911708;
export declare const LAYOUT_MAGIC = 810371924;
export declare const LAYOUT_VERSION = 2;
export declare const LOS_OUT: {
    readonly BYTES: 16;
    readonly minClearMm: 0;
    readonly requiredMm: 4;
    readonly critStep: 8;
    readonly firstBlockStep: 10;
    readonly flags: 12;
    readonly rank: 13;
    readonly steps: 14;
};
export declare const LOS_PAIR: {
    readonly BYTES: 32;
    readonly ax: 0;
    readonly ay: 4;
    readonly bx: 8;
    readonly by: 12;
    readonly eyeAMm: 16;
    readonly tgtBMm: 20;
    readonly eyeBMm: 24;
    readonly tgtAMm: 28;
};
export declare const LOS_PARAMS: {
    readonly BYTES: 48;
    readonly pairs: 0;
    readonly count: 4;
    readonly out: 8;
    readonly outBytes: 12;
    readonly margins: 16;
    readonly cols: 20;
    readonly rows: 24;
    readonly cellMm: 28;
    readonly groundPage: 32;
    readonly surfacePage: 36;
    readonly canopyPage: 40;
    readonly flags: 44;
};
export interface LayoutSpec {
    readonly name: string;
    readonly version: number;
    readonly magic: number;
    readonly regions: readonly RegionSpec[];
    readonly parts: readonly PartSpec[];
    readonly records: readonly RecordSpec[];
    readonly counters: Readonly<Record<string, number>>;
    readonly numbers: Readonly<Record<string, {
        readonly value: number;
        readonly doc: string;
    }>>;
}
export declare const PARTS: {
    readonly header: {
        readonly offset: 1048576;
        readonly count: 1;
    };
    readonly cancelEpochs: {
        readonly offset: 1048640;
        readonly count: 32;
    };
    readonly poolControl: {
        readonly offset: 1048768;
        readonly count: 4;
    };
    readonly jobSlots: {
        readonly offset: 1052672;
        readonly count: 64;
    };
    readonly heapExtents: {
        readonly offset: 1069056;
        readonly count: 256;
    };
    readonly jobParams: {
        readonly offset: 1572864;
        readonly count: 524288;
    };
    readonly pageTable: {
        readonly offset: 18874368;
        readonly count: 917504;
    };
    readonly pageBase: {
        readonly offset: 22544384;
        readonly count: 131072;
    };
    readonly pageMinQ: {
        readonly offset: 23068672;
        readonly count: 131072;
    };
    readonly pageMaxQ: {
        readonly offset: 23330816;
        readonly count: 131072;
    };
    readonly pageCrc: {
        readonly offset: 23592960;
        readonly count: 131072;
    };
    readonly pageShift: {
        readonly offset: 24117248;
        readonly count: 131072;
    };
    readonly pageFlags: {
        readonly offset: 24248320;
        readonly count: 131072;
    };
    readonly pageSourceRank: {
        readonly offset: 24379392;
        readonly count: 131072;
    };
    readonly pageCodec: {
        readonly offset: 24510464;
        readonly count: 131072;
    };
    readonly derivedStamp: {
        readonly offset: 24641536;
        readonly count: 786432;
    };
    readonly blockTable: {
        readonly offset: 27787264;
        readonly count: 4096;
    };
    readonly blockReferenced: {
        readonly offset: 27852800;
        readonly count: 4096;
    };
};
export declare const PYRAMID_PARAMS: {
    readonly BYTES: 68;
    readonly dst: 0;
    readonly result: 4;
    readonly cols: 8;
    readonly cellBytes: 12;
    readonly rule: 16;
    readonly swSrc: 20;
    readonly swBase: 24;
    readonly swShift: 28;
    readonly seSrc: 32;
    readonly seBase: 36;
    readonly seShift: 40;
    readonly nwSrc: 44;
    readonly nwBase: 48;
    readonly nwShift: 52;
    readonly neSrc: 56;
    readonly neBase: 60;
    readonly neShift: 64;
};
export declare const PYRAMID_RESULT: {
    readonly BYTES: 20;
    readonly base: 0;
    readonly shift: 4;
    readonly minQ: 8;
    readonly maxQ: 12;
    readonly valid: 16;
};
export interface PartSpec {
    readonly name: string;
    readonly region: string;
    readonly at: number;
    readonly of: string;
    readonly count: number;
    readonly writer: string;
    readonly doc: string;
}
export declare const REGIONS: {
    readonly linker: {
        readonly offset: 0;
        readonly bytes: 1048576;
    };
    readonly control: {
        readonly offset: 1048576;
        readonly bytes: 1048576;
    };
    readonly workerBlocks: {
        readonly offset: 2097152;
        readonly bytes: 16777216;
    };
    readonly tables: {
        readonly offset: 18874368;
        readonly bytes: 10485760;
    };
    readonly sim: {
        readonly offset: 29360128;
        readonly bytes: 4194304;
    };
};
export interface RecordSpec {
    readonly name: string;
    readonly bytes: number;
    readonly doc: string;
    readonly fields: readonly FieldSpec[];
}
export interface RegionSpec {
    readonly name: string;
    readonly bytes: number;
    readonly writer: string;
    readonly doc: string;
}
export declare const SAMPLE_OUT: {
    readonly BYTES: 12;
    readonly groundMm: 0;
    readonly objectMm: 4;
    readonly flags: 8;
    readonly rank: 9;
    readonly reserved: 10;
};
export declare const SAMPLE_PARAMS: {
    readonly BYTES: 36;
    readonly points: 0;
    readonly count: 4;
    readonly out: 8;
    readonly groundPage: 12;
    readonly surfacePage: 16;
    readonly canopyPage: 20;
    readonly cols: 24;
    readonly rows: 28;
    readonly cellMm: 32;
};
export declare const SIZES: {
    readonly workerCapacity: 8;
    readonly workerBlockBytes: 2097152;
    readonly stackBytes: 262144;
    readonly canaryBytes: 4096;
    readonly canaryByte: 165;
    readonly contextAt: 262144;
    readonly scratchAt: 266240;
    readonly scratchBytes: 1830912;
    readonly wasmPageBytes: 65536;
    readonly poolBlockBytes: 524288;
    readonly jobParamsBytes: 8192;
    readonly tilesPerPlane: 16384;
    readonly storedPlanes: 8;
    readonly derivedKinds: 48;
};
export declare const SLOPE_PARAMS: {
    readonly BYTES: 32;
    readonly groundPage: 0;
    readonly cols: 4;
    readonly rows: 8;
    readonly cellMm: 12;
    readonly tileCol: 16;
    readonly tileRow: 20;
    readonly dst: 24;
    readonly result: 28;
};
export declare const SLOPE_RESULT: {
    readonly BYTES: 12;
    readonly least: 0;
    readonly most: 4;
    readonly valid: 8;
};
export declare const TERRAIN_LAYOUT: LayoutSpec;
export declare const TILE_CODEC_PARAMS: {
    readonly BYTES: 40;
    readonly src: 0;
    readonly srcBytes: 4;
    readonly dst: 8;
    readonly dstBytes: 12;
    readonly staging: 16;
    readonly cols: 20;
    readonly cellBytes: 24;
    readonly codec: 28;
    readonly checkCrc: 32;
    readonly crc: 36;
};
export declare const UPSAMPLE_PARAMS: {
    readonly BYTES: 88;
    readonly dst: 0;
    readonly result: 4;
    readonly cols: 8;
    readonly cellBytes: 12;
    readonly steps: 16;
    readonly col0: 20;
    readonly row0: 24;
    readonly lastCol: 28;
    readonly lastRow: 32;
    readonly swSrc: 36;
    readonly swBase: 40;
    readonly swShift: 44;
    readonly seSrc: 48;
    readonly seBase: 52;
    readonly seShift: 56;
    readonly nwSrc: 60;
    readonly nwBase: 64;
    readonly nwShift: 68;
    readonly neSrc: 72;
    readonly neBase: 76;
    readonly neShift: 80;
    readonly reserved: 84;
};
export declare const VIEWSHED_PARAMS: {
    readonly BYTES: 128;
    readonly groundPage: 0;
    readonly surfacePage: 4;
    readonly canopyPage: 8;
    readonly meanPage: 12;
    readonly cols: 16;
    readonly rows: 20;
    readonly cellMm: 24;
    readonly flags: 28;
    readonly obsCol: 32;
    readonly obsRow: 36;
    readonly eyeMm: 40;
    readonly radiusCells: 44;
    readonly innerRadiusCells: 48;
    readonly limLx: 52;
    readonly limLy: 56;
    readonly limRx: 60;
    readonly limRy: 64;
    readonly winCol: 68;
    readonly winRow: 72;
    readonly winCols: 76;
    readonly winRows: 80;
    readonly blk: 84;
    readonly obj: 88;
    readonly ranks: 92;
    readonly out: 96;
    readonly sectorsPerOctant: 100;
    readonly first: 104;
    readonly end: 108;
    readonly targetMm: 112;
    readonly margins: 116;
    readonly reserved: 120;
};
export declare const WORKER_CONTEXT: {
    readonly BYTES: 4096;
    readonly scratchBase: 0;
    readonly scratchBytes: 4;
    readonly lastError: 8;
    readonly workerIndex: 12;
    readonly scratchHighWater: 16;
    readonly counters: 20;
    readonly reserved: 212;
};
export declare function fieldOffsets(record: RecordSpec): Readonly<Record<string, number>>;
export declare function layoutFaults(layout: LayoutSpec): string[];
export declare function regionOffsets(layout: LayoutSpec): Readonly<Record<string, number>>;
```

## `@miltiadis/domain/pmtiles`

```ts
export declare const PM_HEADER_BYTES = 127;
export declare const PM_MAX_ZOOM = 26;
export type PmCompression = keyof typeof COMPRESSION_CODES;
export interface PmDirectories {
    readonly root: Uint8Array;
    readonly leaves: Uint8Array;
}
export interface PmEntry {
    readonly tileId: number;
    readonly offset: number;
    readonly length: number;
    readonly runLength: number;
}
export interface PmHeader {
    readonly rootOffset: number;
    readonly rootLength: number;
    readonly metadataOffset: number;
    readonly metadataLength: number;
    readonly leavesOffset: number;
    readonly leavesLength: number;
    readonly dataOffset: number;
    readonly dataLength: number;
    readonly addressedTiles: number;
    readonly tileEntries: number;
    readonly tileContents: number;
    readonly clustered: boolean;
    readonly internalCompression: PmCompression;
    readonly tileCompression: PmCompression;
    readonly tileType: PmTileType;
    readonly minZoom: number;
    readonly maxZoom: number;
    readonly minLonE7: number;
    readonly minLatE7: number;
    readonly maxLonE7: number;
    readonly maxLatE7: number;
    readonly centerZoom: number;
    readonly centerLonE7: number;
    readonly centerLatE7: number;
}
export type PmTileType = keyof typeof TILE_TYPE_CODES;
export declare function buildDirectories(entries: readonly PmEntry[], deflate: DeflatePort): Promise<PmDirectories>;
export declare function encodeDirectory(entries: readonly PmEntry[]): Uint8Array;
export declare function encodeHeader(header: PmHeader): Uint8Array;
export declare function tileIdFromZxy(z: number, x: number, y: number): number;
export declare function zoomOfTileId(tileId: number): number;
```

## `@miltiadis/domain/testing`

```ts
export type DetMathVectorsHex = Readonly<Record<string, string>>;
export declare const IDENTITY_ANSWERS: IdentityDigests;
export interface IdentityDigests {
    readonly detMath: string;
    readonly geo: string;
    readonly referenceSystems: string;
}
export type MemorySettingsInit = {
    readonly [K in SettingKey]?: SettingValue<K>;
};
export interface SeededInts {
    nextU32(): number;
    below(bound: number): number;
}
export interface Sha256Vector {
    readonly name: string;
    readonly input: Uint8Array;
    readonly sha256Hex: string;
}
export declare function aBenchResult(overrides?: Partial<BenchResult>): BenchResult;
export declare function aHardwareProfile(overrides?: Partial<HardwareProfile>): HardwareProfile;
export declare function aPackLayer(key: PackLayer['key'], overrides?: Partial<PackLayer>): PackLayer;
export declare function aPackManifest(overrides?: Partial<PackManifest>): PackManifest;
export declare function checkHasherContract(factory: HasherFactory, vectorsText: string): string[];
export declare function checkPackCatalogueContract(catalogue: PackCatalogue, held: readonly PackDetail[], sortName: (name: string) => string): Promise<string[]>;
export declare function checkSettingsContract(settings: Settings): Promise<string[]>;
export declare function createMemoryPackCatalogue(packs: readonly PackDetail[], sortName: (name: string) => string): PackCatalogue;
export declare function createMemorySettings(initial?: MemorySettingsInit): Settings;
export declare function identityDigests(vectorsHex: DetMathVectorsHex): IdentityDigests;
export declare function installThrowingMath(): () => void;
export declare function readSha256Vectors(text: string): {
    readonly cases: readonly Sha256Vector[];
    readonly problems: readonly string[];
};
export declare function seededInts(seed: number): SeededInts;
export declare function toPackSummary(pack: PackDetail): PackSummary;
```

## `@miltiadis/domain/tiles`

```ts
export type Convex = readonly SquarePoint[];
export type Ground = (z: number) => readonly Convex[];
export interface SquareBox {
    readonly west: number;
    readonly north: number;
    readonly east: number;
    readonly south: number;
}
export type SquarePoint = readonly [
    x: number,
    y: number
];
export declare const TILE_MARGIN: number;
export interface TileArea {
    readonly rings: readonly (readonly SquarePoint[])[];
    readonly value: number | null;
}
export interface TilePlace {
    readonly depth: number;
    readonly place: readonly [
        column: number,
        row: number
    ];
}
export interface TileShare {
    readonly index: number;
    readonly areas: readonly Convex[] | null;
}
export interface VectorPart {
    readonly bytes: Uint8Array;
    readonly depth: number;
    readonly place: readonly [
        column: number,
        row: number
    ];
    readonly areas: readonly Convex[] | null;
    readonly without?: ReadonlySet<string>;
}
export declare class WireReader {
    #private;
    constructor(bytes: Uint8Array);
    get isMore(): boolean;
    varint(): number;
    part(): Uint8Array;
    skip(wire: number): void;
    take(length: number): Uint8Array;
}
export declare function boxGround({ minLonE7, minLatE7, maxLonE7, maxLatE7 }: ExtentE7): Ground;
export declare function boxOf(shape: Convex): SquareBox;
export declare function boxShape({ west, north, east, south }: SquareBox): Convex;
export declare function cut(ground: readonly Convex[], shapes: readonly Convex[]): Cut;
export declare function eachField(bytes: Uint8Array, onField: (field: number, message: WireReader) => boolean): void;
export declare function enlargeHeights(from: Uint32Array, sidePx: number, { depth, place }: TilePlace): Uint32Array<ArrayBuffer>;
export declare function fillHeights(pixels: Uint32Array, sidePx: number): void;
export declare function frameGround(manifest: Framed): Ground;
export declare function joinVectorTiles(parts: readonly VectorPart[]): Uint8Array<ArrayBuffer>;
export declare function layPixels(out: Uint32Array, from: Uint32Array, sidePx: number, areas: readonly Convex[] | null): void;
export declare function meets(a: SquareBox, b: SquareBox): boolean;
export declare function outsideOf(box: SquareBox, shapes: readonly Convex[], quarterings?: number): readonly Convex[];
export declare function readAreas(bytes: Uint8Array, name: string, attribute?: string): TileArea[];
export declare function sharesOf(frames: readonly (readonly Convex[])[], [z, x, y]: readonly [
    z: number,
    x: number,
    y: number
]): readonly TileShare[];
```
