import { expect, test } from 'vitest';
import * as z from 'zod/mini';
import { aBenchResult, aHardwareProfile, aPackManifest } from '../testing/builders.ts';
import { BenchResult, BudgetFile, PerfBudget } from '../schemas/bench.ts';
import { BuildManifest } from '../schemas/build-manifest.ts';
import { DiagnosticRecord } from '../schemas/diagnostics.ts';
import { HardwareProfile } from '../schemas/hardware-profile.ts';
import { PackManifestV2 } from '../schemas/pack-manifest-v2.ts';
import { PrintSettings } from '../schemas/print.ts';
import { SpikeReport } from '../schemas/spike-report.ts';

/** A copy of `value` without the named keys, to leave out the fields that have defaults. */
const without = (value: object, keys: readonly string[]): object =>
  Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key)));

const digest = (c: string): string => c.repeat(64);

const budget = {
  id: 'hash.sha256-64k.time',
  fixture: 'sha256-64k',
  metric: 'ms',
  stat: 'p95',
  budget: 2,
  unit: 'ms',
  gate: 'ci-ratio',
  compare: 'max',
  regress: 0.15,
  since: 'M0',
  patterns: [],
  basis: 'estimate',
} as const;

const budgetFile = { kind: 'perf-budgets', schemaVersion: 1, budgets: [budget] } as const;

const buildManifest = {
  kind: 'build-manifest',
  schemaVersion: 1,
  appVersion: '0.0.0',
  commit: 'example',
  flavour: 'release',
  electron: '0.0.0',
  node: '0.0.0',
  typescript: '0.0.0',
  rustc: '0.0.0',
  lockHashes: { pnpmLock: digest('1'), cargoLock: digest('2') },
  kernels: { sha256: digest('3'), bytes: 4096, abiVersion: 1, layoutHash: 7, builtOn: 'linux' },
  fuses: { RunAsNode: false },
} as const;

const spikeReport = {
  kind: 'spike-report',
  schemaVersion: 1,
  system: 'linux',
  commit: 'example',
  runtime: aHardwareProfile().runtime,
  spikes: [
    {
      id: 'S-01',
      title: 'Isolation under app://',
      outcome: 'pass',
      measured: { crossOriginIsolated: true, sab: 'ok', n: 3 },
      note: '',
    },
  ],
} as const;

const mapPrint = {
  kind: 'map-print',
  schemaVersion: 1,
  paper: 'a4',
  turn: 'wide',
  scale: 25_000,
  across: 2,
  down: 2,
  centre: { latE8: 3_900_000_000, lonE8: 2_200_000_000 },
  title: 'Example',
  drawings: true,
  lighterHills: false,
  signs: true,
} as const;

/** The seven versioned formats, each with a valid sample (the diagnostics record is a log line). */
const versioned = [
  ['hardware-profile', HardwareProfile, aHardwareProfile()],
  ['perf-budgets', BudgetFile, budgetFile],
  ['bench-result', BenchResult, aBenchResult()],
  ['build-manifest', BuildManifest, buildManifest],
  ['spike-report', SpikeReport, spikeReport],
  ['map-print', PrintSettings, mapPrint],
  ['terrain-pack', PackManifestV2, aPackManifest()],
] as const;

test('every persisted format survives JSON text unchanged', { tags: ['format'] }, () => {
  const record = {
    ts: 1_700_000_000_000,
    level: 'info',
    pkg: 'main',
    event: 'app.ready',
    data: { ms: 812.5, ok: true, version: '0.0.0' },
  };
  for (const [kind, schema, sample] of versioned) {
    const back = schema.parse(JSON.parse(JSON.stringify(sample)));
    expect(back, kind).toEqual(sample);
  }
  expect(DiagnosticRecord.parse(JSON.parse(JSON.stringify(record)))).toEqual(record);
});

test(
  'a versioned format refuses a newer version, another kind and an unknown field',
  { tags: ['format'] },
  () => {
    for (const [kind, schema, sample] of versioned) {
      const refused = (change: object): boolean =>
        !schema.safeParse({ ...sample, ...change }).success;
      const next = sample.schemaVersion + 1;
      expect(refused({ schemaVersion: next }), `${kind}: a newer version`).toBe(true);
      expect(refused({ schemaVersion: '1' }), `${kind}: version as text`).toBe(true);
      expect(refused({ kind: 'other' }), `${kind}: kind`).toBe(true);
      expect(refused({ extra: 1 }), `${kind}: unknown field`).toBe(true);
    }
    const profile = aHardwareProfile();
    const nested = { ...profile, cpu: { ...profile.cpu, extra: 1 } };
    expect(HardwareProfile.safeParse(nested).success, 'nested unknown field').toBe(false);
  },
);

test('the hardware profile keeps its two unions and its fixed shapes', { tags: ['format'] }, () => {
  const profile = aHardwareProfile();
  const accepts = (change: object): boolean =>
    HardwareProfile.safeParse({ ...profile, ...change }).success;
  expect(accepts({ webgpu: { status: 'unavailable', reason: 'no-api' } }), 'detail missing').toBe(
    false,
  );
  expect(accepts({ webgpu: { status: 'unavailable', reason: 'tired', detail: '' } })).toBe(false);
  expect(
    accepts({ webgpu: { status: 'available', vendor: 'x' } }),
    'available, fields missing',
  ).toBe(false);
  const windows = (n: number): object => ({
    status: 'done',
    workers: 3,
    seconds: 300,
    windowOpsPerS: Array.from({ length: n }, () => 1),
    perWorkerLastMinuteOpsPerS: 1,
    singleSustainedOpsPerS: 1,
  });
  expect(accepts({ sustained: windows(30) })).toBe(true);
  expect(accepts({ sustained: windows(29) }), '29 windows').toBe(false);
  expect(accepts({ profileId: digest('A') }), 'upper-case digest').toBe(false);
  expect(accepts({ cpu: { ...profile.cpu, logicalCores: 0 } })).toBe(false);
  expect(accepts({ capturedAtMs: 1.5 })).toBe(false);
});

test('a budget fills its defaults and checks its id and ceilings', { tags: ['format'] }, () => {
  const parsed = PerfBudget.parse(without(budget, ['regress', 'patterns']));
  expect(parsed.regress).toBe(0.15);
  expect(parsed.patterns).toEqual([]);
  expect(PerfBudget.safeParse({ ...budget, id: 'App.Cold' }).success).toBe(false);
  expect(PerfBudget.safeParse({ ...budget, regress: 1.5 }).success).toBe(false);
  expect(PerfBudget.safeParse({ ...budget, since: 'v0' }).success).toBe(false);
  expect(PerfBudget.safeParse({ ...budget, budget: null }).success).toBe(true);
  const bareResult = without(aBenchResult().results[0] ?? {}, ['counters']);
  const filled = BenchResult.parse({ ...aBenchResult(), results: [bareResult] });
  expect(filled.results[0]?.counters).toEqual({});
});

test('a diagnostics record is a closed event with small scalar data', { tags: ['format'] }, () => {
  const record = {
    ts: 1,
    level: 'warn',
    pkg: 'worker',
    event: 'csp.violation',
    data: { count: 1 },
  };
  const accepts = (change: object): boolean =>
    DiagnosticRecord.safeParse({ ...record, ...change }).success;
  expect(accepts({})).toBe(true);
  expect(accepts({ event: 'scenario.opened' }), 'event outside the closed set').toBe(false);
  expect(accepts({ data: { 'Bad-Key': 1 } }), 'key not camelCase').toBe(false);
  expect(accepts({ data: { note: 'x'.repeat(121) } }), 'string over 120').toBe(false);
  expect(accepts({ data: { nested: { a: 1 } } }), 'nested value').toBe(false);
  expect(accepts({ extra: true })).toBe(false);
});

/** The JSON Schema nodes below `node` that have properties without a description. */
function undescribed(node: unknown, path: string): string[] {
  if (typeof node !== 'object' || node === null) return [];
  const found: string[] = [];
  const schema = node as Record<string, unknown>;
  const properties = schema['properties'];
  if (typeof properties === 'object' && properties !== null) {
    for (const [name, child] of Object.entries(properties)) {
      const text = (child as Record<string, unknown> | null)?.['description'];
      if (typeof text !== 'string' || text === '') found.push(`${path}.${name}`);
      found.push(...undescribed(child, `${path}.${name}`));
    }
  }
  for (const key of ['items', 'additionalProperties'])
    found.push(...undescribed(schema[key], path));
  for (const key of ['anyOf', 'oneOf', 'allOf']) {
    const list = schema[key];
    if (Array.isArray(list)) for (const entry of list) found.push(...undescribed(entry, path));
  }
  return found;
}

test(
  'every field of every file format has a description in its exported JSON Schema',
  { tags: ['format'] },
  () => {
    const exported = [
      ...versioned.map(([kind, schema]) => [kind, schema] as const),
      ['diagnostics-record', DiagnosticRecord] as const,
    ];
    for (const [kind, schema] of exported) {
      expect(undescribed(z.toJSONSchema(schema), kind), kind).toEqual([]);
    }
  },
);
