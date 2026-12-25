/**
 * Test builders: valid example files with fictional hardware and terrain, for tests of the formats
 * and of the code that reads them (STD-PAT-14; M0 plan 6, 7.1).
 *
 * @remarks
 * Owns: `aHardwareProfile`, `aBenchResult`, `aPackManifest` and `aPackLayer`. Each returns a valid,
 * complete file or part of one and takes the fields to change; a nested object is replaced whole,
 * not merged.
 * Does not own: the schemas (`../schemas/`), any real measurement or any real terrain. The values
 * are made up and describe no real machine or data set (the repository is public: no real data,
 * ever).
 * Runs in: every runtime. No DOM, no Node imports. Never used in production code.
 *
 * Pattern: Builder (STD-PAT-14).
 */
import type { BenchResult } from '../schemas/bench.ts';
import type { HardwareProfile } from '../schemas/hardware-profile.ts';
import type { PackLayer, PackManifest } from '../schemas/pack-manifest-v4.ts';

/** One gibibyte, in bytes. */
const GIB = 1_073_741_824;

/** A digest-shaped value for examples: 64 hexadecimal characters that hash nothing. */
const EXAMPLE_DIGEST = 'ab'.repeat(32);

/** A valid hardware profile of an invented 4-core machine; `overrides` replace top-level fields. */
export function aHardwareProfile(overrides: Partial<HardwareProfile> = {}): HardwareProfile {
  return {
    kind: 'hardware-profile',
    schemaVersion: 1,
    profileId: EXAMPLE_DIGEST,
    capturedAtMs: 1_700_000_000_000,
    app: { version: '0.0.0', commit: 'example', flavour: 'e2e' },
    runtime: { electron: '0.0.0', chromium: '0.0.0', node: '0.0.0', v8: '0.0.0', sqlite: '0.0.0' },
    os: { platform: 'linux', release: 'example', arch: 'x64' },
    cpu: { model: 'Example CPU', logicalCores: 8, physicalCores: 4 },
    memory: { totalBytes: 8 * GIB, freeBytesAtProbe: 4 * GIB },
    isolation: { window: true, worker: true },
    buffers: {
      maxSingleSharedBytes: 2 * GIB,
      maxTotalSharedBytes: 4 * GIB,
      maxWasmSharedPages: 32768,
      commitChargedOnReserve: null,
      atLimit: 'exception',
    },
    rangedRead: {
      fileBytes: GIB,
      sequentialMbPerS: 500,
      range64kP50Ms: 0.2,
      range64kP95Ms: 0.9,
      nodeReadIntoShared: true,
    },
    workers: {
      scaling: [
        { workers: 1, throughputRatio: 1 },
        { workers: 2, throughputRatio: 1.9 },
      ],
      knee: 4,
      utilityWorkerThreads: true,
    },
    graphics: {
      webgl2: true,
      class: 'hardware',
      vendor: 'Example',
      renderer: 'Example GPU',
      maxTextureSize: 16384,
      timerQuery: false,
    },
    webgpu: { status: 'unavailable', reason: 'no-api', detail: 'example' },
    startup: { coldFirstMapFrameMs: 1500, secondMs: 1200, thirdMs: null },
    frame: { emptyMapP50Ms: 8, emptyMapP95Ms: 12, emptyMapP99Ms: 16 },
    calibration: { arithmeticNsPerOp: 1, memoryWalkNsPerOp: 5 },
    power: { onBatteryAtStart: false, onBatteryAtEnd: false },
    kernelLoops: {
      sightLineNsPerStep: 10,
      astarNsPerExpansion: 100,
      threefryNsPerBlock: 20,
      recordEncodeNsPerRecord: 50,
    },
    sustained: { status: 'not-run', reason: 'quick-mode' },
    storage: { sqliteVersion: '0.0.0', fts5: true, rtree: true, walOk: true },
    ...overrides,
  };
}

/** A valid benchmark result with one measured budget; `overrides` replace top-level fields. */
export function aBenchResult(overrides: Partial<BenchResult> = {}): BenchResult {
  return {
    kind: 'bench-result',
    schemaVersion: 1,
    runId: 'example-run',
    commit: 'example',
    startedAtMs: 1_700_000_000_000,
    hardwareProfileId: null,
    runtime: { name: 'node', node: '0.0.0', v8: '0.0.0', electron: null },
    kernelSet: 'ts',
    calibration: { arithmeticNsPerOp: 1, memoryWalkNsPerOp: 5 },
    results: [
      {
        budgetId: 'hash.sha256-64k.time',
        value: 0.75,
        unit: 'ms',
        samples: 100,
        processRuns: 5,
        checksum: EXAMPLE_DIGEST,
        counters: { blocks: 1024 },
      },
    ],
    ...overrides,
  };
}

/**
 * A valid layer of a pack manifest: the archive of `key`, vector tiles for `basemap` and
 * `contours`, raster tiles for the other two; `overrides` replace fields.
 */
export function aPackLayer(key: PackLayer['key'], overrides: Partial<PackLayer> = {}): PackLayer {
  const isVector = key === 'basemap' || key === 'contours';
  const isElevation = key === 'elevation';
  return {
    key,
    format: 'pmtiles',
    encoding: isVector ? 'mvt' : isElevation ? 'terrarium-png' : 'webp',
    path: `${key}.pmtiles`,
    bytes: 4096,
    fileSha256: EXAMPLE_DIGEST,
    contentHash: EXAMPLE_DIGEST,
    minZoom: 8,
    maxZoom: 15,
    tileSizePx: isVector ? null : isElevation ? 512 : 256,
    tileCount: 12,
    sourceCellMm: isVector ? null : 1000,
    vectorLayers: isVector ? ['road', 'water'] : [],
    demStepInv: isElevation ? 64 : null,
    noDataFilled: false,
    verticalErrorMm: null,
    acquiredOn: null,
    ...overrides,
  };
}

/**
 * A valid manifest of an invented 5,120 m square of synthetic terrain, with a basemap and an
 * elevation layer and no analysis grid; `overrides` replace top-level fields.
 */
export function aPackManifest(overrides: Partial<PackManifest> = {}): PackManifest {
  return {
    kind: 'terrain-pack',
    schemaVersion: 4,
    id: 'example-pack',
    name: 'Example pack',
    description: 'Synthetic terrain for tests.',
    fictional: true,
    contentHash: EXAMPLE_DIGEST,
    inputsHash: EXAMPLE_DIGEST,
    builtOn: '2026-01-15',
    builder: { version: '0.0.0', gdal: '0.0.0', proj: '0.0.0' },
    frame: {
      utmZone: 34,
      hemisphere: 'N',
      originEastingM: 512_000,
      originNorthingM: 4_096_000,
      widthM: 5120,
      heightM: 5120,
    },
    extentE7: {
      minLonE7: 211_300_000,
      minLatE7: 370_000_000,
      maxLonE7: 212_000_000,
      maxLatE7: 370_600_000,
    },
    grid: {
      maxScaleErrorPpm: 400,
      convergence: { c0: 80_000, cE: 7000, cN: 0, maxFitError: 10 },
    },
    magnetic: {
      model: 'WMM2025',
      validUntil: '2029-12-31',
      evaluatedOn: '2026-01-15',
      declinationMicroDeg: 5_000_000,
      annualChangeMicroDeg: 100_000,
    },
    resolution: { finestCellMm: 1000 },
    verticalDatum: 'EGM2008',
    sources: [
      {
        id: 'synthetic',
        title: 'Generated surface',
        role: 'elevation',
        licence: 'CC0-1.0',
        attribution: 'Synthetic data.',
        acquiredOn: null,
        fileSha256: EXAMPLE_DIGEST,
        fileCount: 1,
        verticalErrorMm: null,
        verticalErrorBasis: null,
        nativeCellMm: 1000,
        difference: null,
        isEstimate: false,
      },
    ],
    licence: 'CC0-1.0',
    attribution: 'Synthetic data.',
    layers: [aPackLayer('basemap'), aPackLayer('elevation')],
    analysisGrid: null,
    quality: null,
    originals: [],
    joinedFrom: [],
    area: null,
    ...overrides,
  };
}
