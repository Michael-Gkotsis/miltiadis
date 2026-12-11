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
import { z } from 'zod';
import { EpochMs, Sha256Hex } from './primitives.ts';

/** The WebGPU probe: either the reason there is no usable adapter, or the adapter's facts. */
export const GpuProbe = z
  .discriminatedUnion('status', [
    z.strictObject({
      status: z.literal('unavailable').describe('There is no usable WebGPU adapter.'),
      reason: z
        .enum(['no-api', 'no-adapter', 'software-adapter', 'limits', 'device-failed'])
        .describe('Why no adapter is usable; a software adapter counts as unavailable.'),
      detail: z.string().max(200).describe('Short text from the probe; no paths or host names.'),
    }),
    z.strictObject({
      status: z
        .literal('available')
        .describe('A hardware WebGPU adapter and device were obtained.'),
      vendor: z.string().max(80).describe('Adapter vendor as WebGPU reports it.'),
      architecture: z.string().max(80).describe('Adapter architecture as WebGPU reports it.'),
      device: z.string().max(120).describe('Adapter device name as WebGPU reports it.'),
      description: z.string().max(200).describe('Adapter description as WebGPU reports it.'),
      isFallbackAdapter: z.boolean().describe('True when WebGPU marks the adapter as a fallback.'),
      maxTextureDimension2D: z.number().int().describe('Largest 2D texture side, in texels.'),
      maxStorageBufferBindingSize: z
        .number()
        .int()
        .describe('Largest storage buffer binding, in bytes.'),
      features: z
        .array(z.string().max(60))
        .max(64)
        .describe('WebGPU feature names the adapter has.'),
    }),
  ])
  .describe('The WebGPU probe result (M0 plan 4.10).');

/** The hardware profile file, version 1. */
export const HardwareProfile = z.strictObject({
  kind: z.literal('hardware-profile').describe('File kind; always hardware-profile.'),
  schemaVersion: z.literal(1).describe('Format version; this schema reads only 1.'),
  profileId: Sha256Hex.describe(
    'SHA-256 of the canonical text of cpu, memory.totalBytes, os, graphics and runtime.',
  ),
  capturedAtMs: EpochMs.describe('When the probe ran, wall clock. The file is never digested.'),
  app: z
    .strictObject({
      version: z.string().describe('Application version.'),
      commit: z.string().describe('Source commit of the build.'),
      flavour: z.enum(['release', 'e2e']).describe('Build flavour (M0 plan 11.2).'),
    })
    .describe('The application build that ran the probe.'),
  runtime: z
    .strictObject({
      electron: z.string().describe('Electron version.'),
      chromium: z.string().describe('Chromium version.'),
      node: z.string().describe('Node.js version.'),
      v8: z.string().describe('V8 version.'),
      sqlite: z.string().describe('SQLite version of node:sqlite.'),
    })
    .describe('Versions of the runtime the probe ran in.'),
  os: z
    .strictObject({
      platform: z.enum(['win32', 'linux']).describe('Operating system family.'),
      release: z.string().describe('Operating system release string.'),
      arch: z.string().describe('CPU architecture, such as x64.'),
    })
    .describe('The operating system.'),
  cpu: z
    .strictObject({
      model: z.string().max(120).describe('CPU model name.'),
      logicalCores: z.number().int().min(1).describe('Logical cores (threads).'),
      physicalCores: z
        .number()
        .int()
        .min(1)
        .nullable()
        .describe('Physical cores from /proc/cpuinfo on Linux; null on Windows at M0.'),
    })
    .describe('The processor.'),
  memory: z
    .strictObject({
      totalBytes: z.number().int().describe('Installed memory, in bytes.'),
      freeBytesAtProbe: z.number().int().describe('Free memory when the probe started, in bytes.'),
    })
    .describe('System memory.'),
  isolation: z
    .strictObject({
      window: z.boolean().describe('crossOriginIsolated in the window.'),
      worker: z.boolean().describe('crossOriginIsolated in a worker.'),
    })
    .describe('Cross-origin isolation, which SharedArrayBuffer needs.'),
  buffers: z
    .strictObject({
      maxSingleSharedBytes: z
        .number()
        .int()
        .describe('Largest single SharedArrayBuffer that allocated, in bytes.'),
      maxTotalSharedBytes: z
        .number()
        .int()
        .describe(
          "Largest total held in 256 MiB blocks, capped by the probe's safety rule, in bytes.",
        ),
      maxWasmSharedPages: z
        .number()
        .int()
        .describe(
          'Largest shared WebAssembly.Memory with initial equal to maximum, in 64 KiB pages.',
        ),
      commitChargedOnReserve: z
        .boolean()
        .nullable()
        .describe(
          'Whether Windows charged commit on reserve (WASM-14); null where not measurable.',
        ),
      atLimit: z
        .enum(['exception', 'crash', 'not-reached'])
        .describe('What happened when an allocation reached the limit.'),
    })
    .describe('Shared-memory ceilings (spike S-05).'),
  rangedRead: z
    .strictObject({
      fileBytes: z.number().int().describe('Size of the test file, in bytes.'),
      sequentialMbPerS: z.number().describe('Sequential read speed, in megabytes per second.'),
      range64kP50Ms: z.number().describe('Median time of a 64 KiB ranged read, in milliseconds.'),
      range64kP95Ms: z
        .number()
        .describe('95th percentile of a 64 KiB ranged read, in milliseconds.'),
      nodeReadIntoShared: z
        .boolean()
        .describe('Whether a Node file read into shared memory returned the right bytes.'),
    })
    .describe('Ranged file reads (spikes S-03 and S-10).'),
  workers: z
    .strictObject({
      scaling: z
        .array(
          z.strictObject({
            workers: z.number().int().describe('Number of workers in this run.'),
            throughputRatio: z.number().describe('Throughput relative to one worker.'),
          }),
        )
        .max(16)
        .describe('One entry per worker count measured.'),
      knee: z.number().int().describe('Worker count after which throughput stops growing.'),
      utilityWorkerThreads: z
        .boolean()
        .describe('Whether worker_threads work inside a utility process (spike S-04).'),
    })
    .describe('Worker scaling.'),
  graphics: z
    .strictObject({
      webgl2: z.boolean().describe('Whether a WebGL2 context was created.'),
      class: z.enum(['hardware', 'software', 'none']).describe('Graphics class (M0 plan 4.10).'),
      vendor: z.string().max(120).describe('Unmasked WebGL vendor string.'),
      renderer: z.string().max(200).describe('Unmasked WebGL renderer string.'),
      maxTextureSize: z.number().int().describe('Largest texture side, in texels.'),
      timerQuery: z.boolean().describe('Whether GPU timer queries are available.'),
    })
    .describe('WebGL2 and the graphics class.'),
  webgpu: GpuProbe.describe('The WebGPU probe; nothing depends on it before M5.'),
  startup: z
    .strictObject({
      coldFirstMapFrameMs: z
        .number()
        .describe('Time to the first map frame on a cold start, in milliseconds.'),
      secondMs: z.number().nullable().describe('The second start, in milliseconds, or null.'),
      thirdMs: z.number().nullable().describe('The third start, in milliseconds, or null.'),
    })
    .describe('Start-up times (spike S-13).'),
  frame: z
    .strictObject({
      emptyMapP50Ms: z.number().describe('Median frame time of the empty map, in milliseconds.'),
      emptyMapP95Ms: z.number().describe('95th percentile frame time, in milliseconds.'),
      emptyMapP99Ms: z.number().describe('99th percentile frame time, in milliseconds.'),
    })
    .describe('Frame times of the empty map.'),
  calibration: z
    .strictObject({
      arithmeticNsPerOp: z.number().describe('Cost of one arithmetic operation, in nanoseconds.'),
      memoryWalkNsPerOp: z.number().describe('Cost of one memory-walk step, in nanoseconds.'),
    })
    .describe('The two calibration loops that scale benchmark results (M0 plan 4.8).'),
  power: z
    .strictObject({
      onBatteryAtStart: z.boolean().describe('On battery when the probe started.'),
      onBatteryAtEnd: z.boolean().describe('On battery when the probe ended.'),
    })
    .describe('Power source, from Electron powerMonitor.'),
  kernelLoops: z
    .strictObject({
      sightLineNsPerStep: z.number().describe('Sight line, nanoseconds per step.'),
      astarNsPerExpansion: z.number().describe('A-star, nanoseconds per node expansion.'),
      threefryNsPerBlock: z.number().describe('Threefry, nanoseconds per block.'),
      recordEncodeNsPerRecord: z.number().describe('Record encoding, nanoseconds per record.'),
    })
    .describe(
      'The four kernel loops on one worker (M0 plan 4.9); the checksum is asserted in each.',
    ),
  sustained: z
    .discriminatedUnion('status', [
      z.strictObject({
        status: z.literal('not-run').describe('The sustained run did not happen.'),
        reason: z
          .enum(['quick-mode', 'on-battery', 'cancelled'])
          .describe('Why the sustained run did not happen.'),
      }),
      z.strictObject({
        status: z.literal('done').describe('The sustained run finished.'),
        workers: z.literal(3).describe('Workers in the run; always 3.'),
        seconds: z.literal(300).describe('Length of the run in seconds; always 300.'),
        windowOpsPerS: z
          .array(z.number())
          .length(30)
          .describe(
            'Operations per second of all three workers together, one value per 10 s window.',
          ),
        perWorkerLastMinuteOpsPerS: z
          .number()
          .describe('Minutes 4 to 5 of the run, operations per second, divided by 3.'),
        singleSustainedOpsPerS: z
          .number()
          .describe('One worker alone for 60 s after the 3-worker run, operations per second.'),
      }),
    ])
    .describe('The 5-minute sustained run (M0 plan 4.9).'),
  storage: z
    .strictObject({
      sqliteVersion: z.string().describe('SQLite version.'),
      fts5: z.boolean().describe('Whether FTS5 is compiled in.'),
      rtree: z.boolean().describe('Whether R-tree is compiled in.'),
      walOk: z.boolean().describe('Whether write-ahead logging could be switched on.'),
    })
    .describe('What node:sqlite offers (spike S-12).'),
});

/** A parsed hardware profile. */
export type HardwareProfile = z.infer<typeof HardwareProfile>;
/** A parsed WebGPU probe result. */
export type GpuProbe = z.infer<typeof GpuProbe>;
