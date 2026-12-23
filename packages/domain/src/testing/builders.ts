/**
 * Test builders: valid example files with fictional hardware, for tests of the formats and of the
 * code that reads them (STD-PAT-14; M0 plan 6, 7.1).
 *
 * @remarks
 * Owns: `aHardwareProfile` and `aBenchResult`. Each returns a valid, complete file and takes the
 * fields to change; a nested object is replaced whole, not merged.
 * Does not own: the schemas (`../schemas/`) or any real measurement. The values are made up and
 * describe no real machine (the repository is public: no real data, ever).
 * Runs in: every runtime. No DOM, no Node imports. Never used in production code.
 *
 * Pattern: Builder (STD-PAT-14).
 */
import type { BenchResult } from '../schemas/bench.ts';
import type { HardwareProfile } from '../schemas/hardware-profile.ts';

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
