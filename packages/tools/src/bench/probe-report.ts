/**
 * `pnpm tools probe:report`: a hardware profile as Markdown, and the budgets restated from it for the
 * owner's signature (M0 plan 3.1, 4.9, 5.2; PA-1; review S1).
 *
 * @remarks
 * Owns: the rules of 5.2, the derating factor of 4.9, the list of later plans' probe-based figures and
 * the text of both documents.
 * Does not own: the profile (`@miltiadis/domain`), the loops and their mix (`@miltiadis/sim/probe-loops`)
 * or any budget: a plan's figure is restated by the owner, not here.
 * Runs in: Node 24 and 26 only.
 *
 * The factor of 4.9 is defined per loop, and a profile holds one rate for the sustained run. So one
 * round of the four loops stands for the geometric mean: the loops weigh about a quarter of a round each.
 *
 * The figures under `FIGURES` and `RESEARCH` are copied from the plans named beside them.
 * A change of one of those plans does not reach this file by itself.
 *
 * @see docs/plans/M00-foundations.md sections 4.9 and 5.2
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { HardwareProfile } from '@miltiadis/domain';
import { PROBE_LOOPS, SUSTAINED_ROUND, type ProbeLoopId } from '@miltiadis/sim/probe-loops';

const GIB = 1024 ** 3;
const MIB = 1024 ** 2;
const RESTATED_FILE = 'budgets-restated-M0.md';
/** The cloud value is the median of this many latest quick probes, and of no fewer than the second. */
const CLOUD_RUNS = 5;
const CLOUD_RUNS_NEEDED = 3;

/** Operations in one run of each loop. */
export type OpsPerRun = Readonly<Record<ProbeLoopId, number>>;

/** What the rules of 5.2 take from a machine. */
export interface RuleInputs {
  readonly physicalCores: number | null;
  readonly logicalCores: number;
  readonly knee: number;
  readonly totalBytes: number;
  readonly maxWasmSharedPages: number;
}

/** The restated quantities of 5.2. */
export interface Restated {
  readonly terrainWorkers: number;
  readonly batchWorkers: number;
  readonly batchTickMs: number;
  readonly terrainCacheBytes: number;
  /** The resident target of R2's table for 8 GB, in GB; it does not follow the machine. */
  readonly residentGb: number;
}

/** The rules of M0 plan 5.2. Where physical cores are not known, the knee stands in for them. */
export function restate(machine: RuleInputs): Restated {
  const { physicalCores, logicalCores, knee, totalBytes, maxWasmSharedPages } = machine;
  const terrain = Math.min(Math.max((physicalCores ?? logicalCores) - 3, 1), 4);
  const batchWorkers = Math.max((physicalCores ?? knee) - 1, 1);
  return {
    // Capped by the knee, but never below the one worker that terrain analysis needs.
    terrainWorkers: Math.max(Math.min(terrain, knee - 2), 1),
    batchWorkers,
    batchTickMs: (300_000 * batchWorkers) / 4_500_000,
    terrainCacheBytes: Math.round(
      Math.min(1.2 * GIB, 0.15 * totalBytes, 0.5 * maxWasmSharedPages * 64 * 1024),
    ),
    residentGb: 3.3,
  };
}

/** The sustained-load figures of one machine against the cloud VM. */
export interface Derating {
  /** `null` when it cannot be computed; `missing` then says why. */
  readonly factor: number | null;
  readonly missing: string;
  /** Sustained time per round over the same machine's short loop times; `null` without a sustained run. */
  readonly sustainLoss: number | null;
  /** Median nanoseconds per operation of the cloud runs; `null` with too few. */
  readonly cloudNsPerOp: HardwareProfile['kernelLoops'] | null;
  readonly cloudRuns: number;
}

/** Nanoseconds of one round of the sustained run at these times per operation. */
function roundNs(times: HardwareProfile['kernelLoops'], ops: OpsPerRun): number {
  const perOp: Readonly<Record<ProbeLoopId, number>> = {
    sightLine: times.sightLineNsPerStep,
    astar: times.astarNsPerExpansion,
    threefry: times.threefryNsPerBlock,
    recordEncode: times.recordEncodeNsPerRecord,
  };
  // SAFETY: the keys of the mix are the loop ids.
  return (Object.keys(SUSTAINED_ROUND) as ProbeLoopId[]).reduce(
    (sum, id) => sum + SUSTAINED_ROUND[id] * ops[id] * perOp[id],
    0,
  );
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const half = Math.floor(sorted.length / 2);
  const upper = sorted[half] ?? 0;
  return sorted.length % 2 === 1 ? upper : ((sorted[half - 1] ?? 0) + upper) / 2;
}

/** The latest quick probes among `cloud`, at most `CLOUD_RUNS`. */
function latestQuick(cloud: readonly HardwareProfile[]): HardwareProfile[] {
  return cloud
    .filter((run) => run.sustained.status === 'not-run' && run.sustained.reason === 'quick-mode')
    .sort((a, b) => a.capturedAtMs - b.capturedAtMs)
    .slice(-CLOUD_RUNS);
}

/** The derating factor of 4.9 and the sustain loss alone. */
export function derate(
  profile: HardwareProfile,
  cloud: readonly HardwareProfile[],
  ops: OpsPerRun,
): Derating {
  const runs = latestQuick(cloud);
  const loop = (name: keyof HardwareProfile['kernelLoops']): number =>
    median(runs.map((run) => run.kernelLoops[name]));
  const cloudNsPerOp =
    runs.length < CLOUD_RUNS_NEEDED
      ? null
      : {
          sightLineNsPerStep: loop('sightLineNsPerStep'),
          astarNsPerExpansion: loop('astarNsPerExpansion'),
          threefryNsPerBlock: loop('threefryNsPerBlock'),
          recordEncodeNsPerRecord: loop('recordEncodeNsPerRecord'),
        };
  const { sustained } = profile;
  const sustainedNs =
    sustained.status === 'done' ? 1e9 / sustained.perWorkerLastMinuteOpsPerS : null;
  const missing =
    sustained.status !== 'done'
      ? `the profile has no sustained run (${sustained.reason})`
      : cloudNsPerOp === null
        ? `${String(runs.length)} quick cloud profiles given, at least ${String(CLOUD_RUNS_NEEDED)} needed`
        : '';
  return {
    factor:
      sustainedNs === null || cloudNsPerOp === null
        ? null
        : sustainedNs / roundNs(cloudNsPerOp, ops),
    missing,
    sustainLoss: sustainedNs === null ? null : sustainedNs / roundNs(profile.kernelLoops, ops),
    cloudNsPerOp,
    cloudRuns: runs.length,
  };
}

/** The probe-based figures of later plans (M0 plan 4.9; review S1): time figures only. */
const FIGURES: readonly (readonly [
  figure: string,
  source: string,
  value: number,
  unit: string,
  limit: string,
])[] = [
  ['Route search, per expansion', 'M5 5.2', 330, 'ns', 'none'],
  ['Route leg of 2 km, worst', 'M5 5.2', 190, 'ms', '200 ms (M5 5.1)'],
  ['Route leg of 20 km, two passes, worst', 'M5 5.2', 1.9, 's', '2 s (M5 5.1)'],
  ['Sight-line walk of 250 to 500 cells', 'M8 5.2', 1.2, 'us', 'none'],
  ['Tick, F-1000-typical', 'M8 5.2', 3.2, 'ms', '5 ms (M8 5.1)'],
  ['Tick, F-1000-dense, two walk helpers', 'M8 5.2', 55, 'ms', '100 ms (M8 5.1)'],
  ['Batch-mode tick, F-platoon, log only', 'M8 5.2', 0.15, 'ms', '0.20 ms on 4 cores (M8 5.1)'],
  ['Sim worker per tick, F-1000-typical', 'M9 5.2', 3.7, 'ms', 'none'],
  ['Sim worker tick, F-1000-dense, one helper', 'M9 5.2', 75, 'ms', '100 ms at 10x (M9 5.2)'],
  ['Batch tick with modules and measures', 'M13 5.2', 0.22, 'ms', '0.16 ms (M13 5.2)'],
  ['500 runs on 3 workers', 'M13 5.2', 413, 's', '300 s (M13 5.1)'],
];

/** What the research measured for loops of the same shape, on its cloud VM with Node 22. */
const RESEARCH: readonly (readonly [loop: string, figure: string])[] = [
  ['Sight-line walk', 'about 3 ns per step in Wasm (M8 5.2, from R4 section 4)'],
  [
    'A* expansion, 8 neighbours',
    '300 ns in Wasm (R4 section 4); 410 ns in TypeScript (R2 PERF-TER-10)',
  ],
  ['Threefry-4x32-20 block', '103 to 112 ns in TypeScript, not unrolled (R4 section 4)'],
  ['Record encode', 'no research figure'],
];

/** A Markdown table with a header row. */
function table(head: readonly string[], rows: readonly (readonly string[])[]): string {
  const line = (cells: readonly string[]): string => `| ${cells.join(' | ')} |`;
  return [line(head), line(head.map(() => '---')), ...rows.map(line)].join('\n');
}

/** Three significant digits, without an exponent. */
const short = (value: number): string => String(Number(value.toPrecision(3)));
const gib = (bytes: number): string => `${short(bytes / GIB)} GiB`;
const factorText = (value: number | null): string =>
  value === null ? 'not available' : value.toFixed(2);

/** A column of 5.2: a nominal machine of `cores` cores with 8 GB and no ceiling below the cap. */
const column = (cores: number): Restated =>
  restate({
    physicalCores: cores,
    logicalCores: cores,
    knee: cores,
    totalBytes: 8 * GIB,
    maxWasmSharedPages: 65_536,
  });

function restatedSection(profile: HardwareProfile): string {
  const { cpu, workers, memory, buffers } = profile;
  const measured = restate({
    physicalCores: cpu.physicalCores,
    logicalCores: cpu.logicalCores,
    knee: workers.knee,
    totalBytes: memory.totalBytes,
    maxWasmSharedPages: buffers.maxWasmSharedPages,
  });
  const four = column(4);
  const six = column(6);
  const own = (cpu.physicalCores ?? workers.knee) >= 6 ? six : four;
  const row = (quantity: string, rule: string, show: (of: Restated) => string): string[] => [
    quantity,
    rule,
    show(four),
    show(six),
    show(measured) === show(own) ? show(measured) : `${show(measured)} (changed)`,
  ];
  return [
    '## Restated budgets (M0 plan 5.2)',
    '',
    `Estimates until the M2 and M8 measurements exist. "(changed)" marks a figure of this machine that differs from the ${own === six ? '6' : '4'}-core column; the owner signs a changed table (PA-1).`,
    '',
    table(
      ['Quantity', 'Rule', '4 cores, 8 GB', '6 cores, 8 GB', 'This machine'],
      [
        row(
          'Terrain workers',
          '`clamp(physicalCores - 3, 1, 4)`, capped by `knee - 2`, at least 1',
          (of) => String(of.terrainWorkers),
        ),
        row('Batch workers', 'physical cores - 1 (knee - 1 where unknown)', (of) =>
          String(of.batchWorkers),
        ),
        row('Batch time per tick', '`300 s x batch workers / 4,500,000 ticks`', (of) => {
          return `${of.batchTickMs.toFixed(2)} ms`;
        }),
        row(
          'Terrain cache cap',
          '`min(1.2 GiB, 0.15 x total memory, 0.5 x maxWasmSharedPages x 64 KiB)`',
          (of) => gib(of.terrainCacheBytes),
        ),
        row(
          'App resident target',
          'the 8 GB table of R2 section 0',
          (of) => `${String(of.residentGb)} GB`,
        ),
      ],
    ),
    '',
    `Measured: ${String(cpu.physicalCores ?? 'unknown')} physical cores, knee ${String(workers.knee)}, ${gib(memory.totalBytes)} of memory, largest shared Wasm memory ${gib(buffers.maxWasmSharedPages * 64 * 1024)}.`,
  ].join('\n');
}

/** Time per operation of each loop on this machine and on the cloud VM. */
function loopTable(profile: HardwareProfile, derating: Derating): string {
  const loops: readonly (readonly [string, keyof HardwareProfile['kernelLoops']])[] = [
    ['Sight line, per step', 'sightLineNsPerStep'],
    ['A* expansion, per node', 'astarNsPerExpansion'],
    ['Threefry, per block', 'threefryNsPerBlock'],
    ['Record encode, per record', 'recordEncodeNsPerRecord'],
  ];
  return table(
    ['Loop', 'This machine, short run', 'Cloud VM, median'],
    loops.map(([name, key]) => [
      name,
      `${short(profile.kernelLoops[key])} ns`,
      derating.cloudNsPerOp === null ? 'not available' : `${short(derating.cloudNsPerOp[key])} ns`,
    ]),
  );
}

function deratingSection(profile: HardwareProfile, derating: Derating): string {
  const { factor, sustainLoss, missing, cloudRuns } = derating;
  const { sustained } = profile;
  return [
    '## Derating factor (M0 plan 4.9)',
    '',
    `Derating factor: **${factorText(factor)}**${missing === '' ? '' : ` (${missing})`}.`,
    'It is the sustained time per round of the four loops in minutes 4 to 5 of the 3-worker run, over the time of one round on the cloud VM. A round stands in for the geometric mean of the four loops, which weigh about a quarter of it each.',
    '',
    `- Cloud runs in the median: ${String(cloudRuns)}.`,
    `- Sustain loss alone (against this machine's short loop times): ${factorText(sustainLoss)}.`,
    `- Single-thread baseline, one worker after the 3-worker run: ${sustained.status === 'done' ? `${short(sustained.singleSustainedOpsPerS)} rounds per second` : 'not available'}.`,
    '',
    loopTable(profile, derating),
    '',
    'Research figures for the same loop shapes (4-core cloud VM, Node 22):',
    '',
    table(['Loop', 'Figure'], RESEARCH),
  ].join('\n');
}

function figuresSection(factor: number | null): string {
  return [
    '## Probe-based figures of later plans, derated',
    '',
    'For the review at stop A. Restating a plan is decided there and at M8 stop A; nothing here changes a budget.',
    '',
    table(
      ['Figure', 'Source', "Plan's figure", 'On this machine', 'Budget'],
      FIGURES.map(([figure, source, value, unit, limit]) => [
        figure,
        source,
        `${String(value)} ${unit}`,
        factor === null ? 'not available' : `${short(value * factor)} ${unit}`,
        limit,
      ]),
    ),
  ].join('\n');
}

/** The head of both documents: which profile they come from. */
function source(profile: HardwareProfile): string {
  const { profileId, capturedAtMs, app, runtime } = profile;
  return `Profile \`${profileId.slice(0, 12)}\`, captured ${new Date(capturedAtMs).toISOString().slice(0, 10)}, application ${app.version} (${app.commit}, ${app.flavour}), Electron ${runtime.electron}.`;
}

/** The text of `budgets-restated-M0.md`. */
export function renderBudgets(
  profile: HardwareProfile,
  cloud: readonly HardwareProfile[],
  ops: OpsPerRun,
): string {
  const derating = derate(profile, cloud, ops);
  return [
    '# Budgets restated for the measured machine (M0)',
    '',
    `Written by \`pnpm tools probe:report\`; not edited by hand. ${source(profile)}`,
    '',
    restatedSection(profile),
    '',
    deratingSection(profile, derating),
    '',
    figuresSection(derating.factor),
    '',
  ].join('\n');
}

/** Where a profile differs from the reference machine (shared decisions 3.5; M0 plan 3.1). */
function differences(profile: HardwareProfile): string[] {
  const { cpu, os, graphics, memory } = profile;
  const found: string[] = [];
  const expect = (what: string, holds: boolean, is: string): void => {
    if (!holds) found.push(`- ${what}: ${is}`);
  };
  expect('Logical cores, expected 8', cpu.logicalCores === 8, String(cpu.logicalCores));
  expect('Physical cores, expected 4', cpu.physicalCores === 4, String(cpu.physicalCores));
  expect('Platform, expected linux', os.platform === 'linux', os.platform);
  expect('Graphics class, expected hardware', graphics.class === 'hardware', graphics.class);
  expect('Renderer, expected AMD Radeon Vega', /vega/i.test(graphics.renderer), graphics.renderer);
  const total = memory.totalBytes / GIB;
  expect('Memory, expected near 14 GiB', total >= 13 && total <= 15, gib(memory.totalBytes));
  return found.length === 0 ? ['None.'] : found;
}

function measurements(profile: HardwareProfile): string {
  const { cpu, os, graphics, memory, buffers, rangedRead, workers, webgpu, startup } = profile;
  const { isolation, frame, calibration, sustained, storage, power } = profile;
  const rows: string[][] = [
    [
      'Processor',
      `${cpu.model}; ${String(cpu.physicalCores ?? 'unknown')} physical, ${String(cpu.logicalCores)} logical cores`,
    ],
    [
      'Memory',
      `${gib(memory.totalBytes)} total, ${gib(memory.freeBytesAtProbe)} free at the start`,
    ],
    ['System', `${os.platform} ${os.release} ${os.arch}`],
    [
      'Graphics',
      `${graphics.class}: ${graphics.renderer}; largest texture ${String(graphics.maxTextureSize)}`,
    ],
    [
      'WebGPU',
      // A browser may leave the description empty.
      webgpu.status === 'available'
        ? webgpu.description || `available: ${webgpu.vendor} ${webgpu.architecture}`.trim()
        : `unavailable: ${webgpu.reason}`,
    ],
    [
      'Cross-origin isolation',
      `window ${String(isolation.window)}, worker ${String(isolation.worker)}`,
    ],
    ['Largest shared buffer', gib(buffers.maxSingleSharedBytes)],
    ['Largest total of shared buffers', gib(buffers.maxTotalSharedBytes)],
    ['Largest shared Wasm memory', `${String(buffers.maxWasmSharedPages)} pages of 64 KiB`],
    ['At the limit', buffers.atLimit],
    ['Commit charged on reserve', String(buffers.commitChargedOnReserve ?? 'not measurable')],
    [
      'Sequential read',
      `${short(rangedRead.sequentialMbPerS)} MB/s of ${short(rangedRead.fileBytes / MIB)} MiB`,
    ],
    [
      '64 KiB range, p50 and p95',
      `${short(rangedRead.range64kP50Ms)} ms, ${short(rangedRead.range64kP95Ms)} ms`,
    ],
    ['Node read into shared memory', String(rangedRead.nodeReadIntoShared)],
    [
      'Worker scaling',
      workers.scaling.map((s) => `${String(s.workers)}: ${short(s.throughputRatio)}`).join(', '),
    ],
    ['Worker knee', String(workers.knee)],
    ['Worker threads in a utility process', String(workers.utilityWorkerThreads)],
    ['First map frame of this start', `${short(startup.coldFirstMapFrameMs)} ms`],
    [
      'Empty-map frame, p50, p95, p99',
      `${short(frame.emptyMapP50Ms)} ms, ${short(frame.emptyMapP95Ms)} ms, ${short(frame.emptyMapP99Ms)} ms`,
    ],
    [
      'Calibration',
      `arithmetic ${short(calibration.arithmeticNsPerOp)} ns, memory walk ${short(calibration.memoryWalkNsPerOp)} ns`,
    ],
    [
      'Sustained run',
      sustained.status === 'done'
        ? `${short(sustained.perWorkerLastMinuteOpsPerS)} rounds per second and worker in minutes 4 to 5`
        : `not run: ${sustained.reason}`,
    ],
    [
      'On battery, start and end',
      `${String(power.onBatteryAtStart)}, ${String(power.onBatteryAtEnd)}`,
    ],
    [
      'SQLite',
      `${storage.sqliteVersion}; FTS5 ${String(storage.fts5)}, R-tree ${String(storage.rtree)}, WAL ${String(storage.walOk)}`,
    ],
  ];
  return table(['Measure', 'Value'], rows);
}

/** The report of one profile: the machine and its measurements, then the restated budgets. */
export function renderReport(
  profile: HardwareProfile,
  cloud: readonly HardwareProfile[],
  ops: OpsPerRun,
): string {
  const derating = derate(profile, cloud, ops);
  return [
    '# Hardware probe report',
    '',
    source(profile),
    '',
    measurements(profile),
    '',
    "The probe file sits in the system's file cache, so the ranged reads measure the handler path, not the disk.",
    '',
    '## Differences from the reference machine',
    '',
    ...differences(profile),
    '',
    restatedSection(profile),
    '',
    deratingSection(profile, derating),
    '',
    figuresSection(derating.factor),
    '',
  ].join('\n');
}

const USAGE = 'probe:report <profile> [--cloud <profile>...] [--out <folder>]';

interface Arguments {
  readonly profile: string;
  readonly cloud: readonly string[];
  readonly out: string | undefined;
}

function parseArguments(args: readonly string[]): Arguments {
  const [profile, ...rest] = args;
  const cloud: string[] = [];
  let out: string | undefined;
  let flag = '';
  for (const arg of rest) {
    if (arg === '--cloud' || arg === '--out') flag = arg;
    else if (flag === '--cloud') cloud.push(arg);
    else if (flag === '--out' && out === undefined) out = arg;
    else throw new Error(USAGE);
  }
  if (profile === undefined || profile.startsWith('--')) throw new Error(USAGE);
  return { profile, cloud, out };
}

/** Reads and checks one profile; a relative path is taken from the current folder. */
function readProfile(path: string): HardwareProfile {
  return HardwareProfile.parse(JSON.parse(readFileSync(resolve(path), 'utf8')));
}

/** Runs the command: the report on the output, the restated budgets into their file. */
export function runProbeReport(
  root: string,
  args: readonly string[],
): { readonly output: readonly string[]; readonly status: number } {
  const request = parseArguments(args);
  const profile = readProfile(request.profile);
  const cloud = request.cloud.map(readProfile);
  // SAFETY: the record of the loops has the loop ids as its keys.
  const ops = Object.fromEntries(
    Object.entries(PROBE_LOOPS).map(([id, create]) => [id, create().opsPerRun]),
  ) as OpsPerRun;
  const folder =
    request.out === undefined ? join(root, 'docs', 'performance') : resolve(request.out);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, RESTATED_FILE), renderBudgets(profile, cloud, ops));
  return { output: [renderReport(profile, cloud, ops)], status: 0 };
}
