/**
 * The hardware profile file, version 1 (M0 plan 3.1; `docs/formats/hardware-profile.md`).
 *
 * @remarks
 * Owns: `GpuProbe` and `HardwareProfile`, the single definition of `<userData>/hardware-profile.json`
 * and of the reference-machine copies under `packages/tools/src/bench/baselines/`.
 * Does not own: how the probe measures (M00-T22, T24) or how `profileId` is computed.
 * Runs in: every runtime. No DOM, no Node imports.
 *
 * The profile holds hardware names and no user name, host name or path (STD-LOG-02). It is never
 * digested, so wall-clock times and fractional milliseconds are allowed. Every field carries a
 * description (STD-CMT-21); `formats.test.ts` proves it.
 *
 * @see docs/plans/M00-foundations.md section 3.1
 */
import * as z from 'zod/mini';
import { EpochMs, Sha256Hex } from './primitives.ts';

/** The WebGPU probe: either the reason there is no usable adapter, or the adapter's facts. */
export const GpuProbe = z
  .discriminatedUnion('status', [
    z.strictObject({
      status: z.literal('unavailable').check(z.describe('There is no usable WebGPU adapter.')),
      reason: z
        .enum(['no-api', 'no-adapter', 'software-adapter', 'limits', 'device-failed'])
        .check(z.describe('Why no adapter is usable; a software adapter counts as unavailable.')),
      detail: z
        .string()
        .check(z.maxLength(200), z.describe('Short text from the probe; no paths or host names.')),
    }),
    z.strictObject({
      status: z
        .literal('available')
        .check(z.describe('A hardware WebGPU adapter and device were obtained.')),
      vendor: z.string().check(z.maxLength(80), z.describe('Adapter vendor as WebGPU reports it.')),
      architecture: z
        .string()
        .check(z.maxLength(80), z.describe('Adapter architecture as WebGPU reports it.')),
      device: z
        .string()
        .check(z.maxLength(120), z.describe('Adapter device name as WebGPU reports it.')),
      description: z
        .string()
        .check(z.maxLength(200), z.describe('Adapter description as WebGPU reports it.')),
      isFallbackAdapter: z
        .boolean()
        .check(z.describe('True when WebGPU marks the adapter as a fallback.')),
      maxTextureDimension2D: z
        .number()
        .check(z.int(), z.describe('Largest 2D texture side, in texels.')),
      maxStorageBufferBindingSize: z
        .number()
        .check(z.int(), z.describe('Largest storage buffer binding, in bytes.')),
      features: z
        .array(z.string().check(z.maxLength(60)))
        .check(z.maxLength(64), z.describe('WebGPU feature names the adapter has.')),
    }),
  ])
  .check(z.describe('The WebGPU probe result (M0 plan 4.10).'));

/** The hardware profile file, version 1. */
export const HardwareProfile = z.strictObject({
  kind: z.literal('hardware-profile').check(z.describe('File kind; always hardware-profile.')),
  schemaVersion: z.literal(1).check(z.describe('Format version; this schema reads only 1.')),
  profileId: Sha256Hex.check(
    z.describe(
      'SHA-256 of the canonical text of cpu, memory.totalBytes, os, graphics and runtime.',
    ),
  ),
  capturedAtMs: EpochMs.check(
    z.describe('When the probe ran, wall clock. The file is never digested.'),
  ),
  app: z
    .strictObject({
      version: z.string().check(z.describe('Application version.')),
      commit: z.string().check(z.describe('Source commit of the build.')),
      flavour: z.enum(['release', 'e2e']).check(z.describe('Build flavour (M0 plan 11.2).')),
    })
    .check(z.describe('The application build that ran the probe.')),
  runtime: z
    .strictObject({
      electron: z.string().check(z.describe('Electron version.')),
      chromium: z.string().check(z.describe('Chromium version.')),
      node: z.string().check(z.describe('Node.js version.')),
      v8: z.string().check(z.describe('V8 version.')),
      sqlite: z.string().check(z.describe('SQLite version of node:sqlite.')),
    })
    .check(z.describe('Versions of the runtime the probe ran in.')),
  os: z
    .strictObject({
      platform: z.enum(['win32', 'linux']).check(z.describe('Operating system family.')),
      release: z.string().check(z.describe('Operating system release string.')),
      arch: z.string().check(z.describe('CPU architecture, such as x64.')),
    })
    .check(z.describe('The operating system.')),
  cpu: z
    .strictObject({
      model: z.string().check(z.maxLength(120), z.describe('CPU model name.')),
      logicalCores: z.number().check(z.int(), z.gte(1), z.describe('Logical cores (threads).')),
      physicalCores: z
        .nullable(z.number().check(z.int(), z.gte(1)))
        .check(z.describe('Physical cores from /proc/cpuinfo on Linux; null on Windows at M0.')),
    })
    .check(z.describe('The processor.')),
  memory: z
    .strictObject({
      totalBytes: z.number().check(z.int(), z.describe('Installed memory, in bytes.')),
      freeBytesAtProbe: z
        .number()
        .check(z.int(), z.describe('Free memory when the probe started, in bytes.')),
    })
    .check(z.describe('System memory.')),
  isolation: z
    .strictObject({
      window: z.boolean().check(z.describe('crossOriginIsolated in the window.')),
      worker: z.boolean().check(z.describe('crossOriginIsolated in a worker.')),
    })
    .check(z.describe('Cross-origin isolation, which SharedArrayBuffer needs.')),
  buffers: z
    .strictObject({
      maxSingleSharedBytes: z
        .number()
        .check(z.int(), z.describe('Largest single SharedArrayBuffer that allocated, in bytes.')),
      maxTotalSharedBytes: z
        .number()
        .check(
          z.int(),
          z.describe(
            "Largest total held in 256 MiB blocks, capped by the probe's safety rule, in bytes.",
          ),
        ),
      maxWasmSharedPages: z
        .number()
        .check(
          z.int(),
          z.describe(
            'Largest shared WebAssembly.Memory with initial equal to maximum, in 64 KiB pages.',
          ),
        ),
      commitChargedOnReserve: z
        .nullable(z.boolean())
        .check(
          z.describe(
            'Whether Windows charged commit on reserve (WASM-14); null where not measurable.',
          ),
        ),
      atLimit: z
        .enum(['exception', 'crash', 'not-reached'])
        .check(z.describe('What happened when an allocation reached the limit.')),
    })
    .check(z.describe('Shared-memory ceilings (spike S-05).')),
  rangedRead: z
    .strictObject({
      fileBytes: z.number().check(z.int(), z.describe('Size of the test file, in bytes.')),
      sequentialMbPerS: z
        .number()
        .check(z.describe('Sequential read speed, in megabytes per second.')),
      range64kP50Ms: z
        .number()
        .check(z.describe('Median time of a 64 KiB ranged read, in milliseconds.')),
      range64kP95Ms: z
        .number()
        .check(z.describe('95th percentile of a 64 KiB ranged read, in milliseconds.')),
      nodeReadIntoShared: z
        .boolean()
        .check(z.describe('Whether a Node file read into shared memory returned the right bytes.')),
    })
    .check(z.describe('Ranged file reads (spikes S-03 and S-10).')),
  workers: z
    .strictObject({
      scaling: z
        .array(
          z.strictObject({
            workers: z.number().check(z.int(), z.describe('Number of workers in this run.')),
            throughputRatio: z.number().check(z.describe('Throughput relative to one worker.')),
          }),
        )
        .check(z.maxLength(16), z.describe('One entry per worker count measured.')),
      knee: z
        .number()
        .check(z.int(), z.describe('Worker count after which throughput stops growing.')),
      utilityWorkerThreads: z
        .boolean()
        .check(z.describe('Whether worker_threads work inside a utility process (spike S-04).')),
    })
    .check(z.describe('Worker scaling.')),
  graphics: z
    .strictObject({
      webgl2: z.boolean().check(z.describe('Whether a WebGL2 context was created.')),
      class: z
        .enum(['hardware', 'software', 'none'])
        .check(z.describe('Graphics class (M0 plan 4.10).')),
      vendor: z.string().check(z.maxLength(120), z.describe('Unmasked WebGL vendor string.')),
      renderer: z.string().check(z.maxLength(200), z.describe('Unmasked WebGL renderer string.')),
      maxTextureSize: z.number().check(z.int(), z.describe('Largest texture side, in texels.')),
      timerQuery: z.boolean().check(z.describe('Whether GPU timer queries are available.')),
    })
    .check(z.describe('WebGL2 and the graphics class.')),
  webgpu: GpuProbe.check(z.describe('The WebGPU probe; nothing depends on it before M5.')),
  startup: z
    .strictObject({
      coldFirstMapFrameMs: z
        .number()
        .check(z.describe('Time to the first map frame on a cold start, in milliseconds.')),
      secondMs: z
        .nullable(z.number())
        .check(z.describe('The second start, in milliseconds, or null.')),
      thirdMs: z
        .nullable(z.number())
        .check(z.describe('The third start, in milliseconds, or null.')),
    })
    .check(z.describe('Start-up times (spike S-13).')),
  frame: z
    .strictObject({
      emptyMapP50Ms: z
        .number()
        .check(z.describe('Median frame time of the empty map, in milliseconds.')),
      emptyMapP95Ms: z.number().check(z.describe('95th percentile frame time, in milliseconds.')),
      emptyMapP99Ms: z.number().check(z.describe('99th percentile frame time, in milliseconds.')),
    })
    .check(z.describe('Frame times of the empty map.')),
  calibration: z
    .strictObject({
      arithmeticNsPerOp: z
        .number()
        .check(z.describe('Cost of one arithmetic operation, in nanoseconds.')),
      memoryWalkNsPerOp: z
        .number()
        .check(z.describe('Cost of one memory-walk step, in nanoseconds.')),
    })
    .check(z.describe('The two calibration loops that scale benchmark results (M0 plan 4.8).')),
  power: z
    .strictObject({
      onBatteryAtStart: z.boolean().check(z.describe('On battery when the probe started.')),
      onBatteryAtEnd: z.boolean().check(z.describe('On battery when the probe ended.')),
    })
    .check(z.describe('Power source, from Electron powerMonitor.')),
  kernelLoops: z
    .strictObject({
      sightLineNsPerStep: z.number().check(z.describe('Sight line, nanoseconds per step.')),
      astarNsPerExpansion: z.number().check(z.describe('A-star, nanoseconds per node expansion.')),
      threefryNsPerBlock: z.number().check(z.describe('Threefry, nanoseconds per block.')),
      recordEncodeNsPerRecord: z
        .number()
        .check(z.describe('Record encoding, nanoseconds per record.')),
    })
    .check(
      z.describe(
        'The four kernel loops on one worker (M0 plan 4.9); the checksum is asserted in each.',
      ),
    ),
  sustained: z
    .discriminatedUnion('status', [
      z.strictObject({
        status: z.literal('not-run').check(z.describe('The sustained run did not happen.')),
        reason: z
          .enum(['quick-mode', 'on-battery', 'cancelled'])
          .check(z.describe('Why the sustained run did not happen.')),
      }),
      z.strictObject({
        status: z.literal('done').check(z.describe('The sustained run finished.')),
        workers: z.literal(3).check(z.describe('Workers in the run; always 3.')),
        seconds: z.literal(300).check(z.describe('Length of the run in seconds; always 300.')),
        windowOpsPerS: z
          .array(z.number())
          .check(
            z.length(30),
            z.describe(
              'Operations per second of all three workers together, one value per 10 s window.',
            ),
          ),
        perWorkerLastMinuteOpsPerS: z
          .number()
          .check(z.describe('Minutes 4 to 5 of the run, operations per second, divided by 3.')),
        singleSustainedOpsPerS: z
          .number()
          .check(
            z.describe('One worker alone for 60 s after the 3-worker run, operations per second.'),
          ),
      }),
    ])
    .check(z.describe('The 5-minute sustained run (M0 plan 4.9).')),
  storage: z
    .strictObject({
      sqliteVersion: z.string().check(z.describe('SQLite version.')),
      fts5: z.boolean().check(z.describe('Whether FTS5 is compiled in.')),
      rtree: z.boolean().check(z.describe('Whether R-tree is compiled in.')),
      walOk: z.boolean().check(z.describe('Whether write-ahead logging could be switched on.')),
    })
    .check(z.describe('What node:sqlite offers (spike S-12).')),
});

/** A parsed hardware profile. */
export type HardwareProfile = z.infer<typeof HardwareProfile>;
/** A parsed WebGPU probe result. */
export type GpuProbe = z.infer<typeof GpuProbe>;
