/**
 * Spike S-20 (M0 plan 10.4; R4 WASM-22): the module check refuses a deliberately wrong module of each
 * kind. The modules are written byte by byte here, so each test shows one fault and nothing else.
 */
import { expect, test } from 'vitest';
import { parseAbi } from './abi.ts';
import { checkModule, type FindingCode } from './check-module.ts';

/** An unsigned LEB128. */
function leb(n: number): number[] {
  const out: number[] = [];
  let v = n;
  do {
    const low = v % 128;
    v = Math.floor(v / 128);
    out.push(v > 0 ? low + 128 : low);
  } while (v > 0);
  return out;
}

const name = (s: string): number[] => [...leb(s.length), ...new TextEncoder().encode(s)];
const section = (id: number, payload: readonly number[]): number[] => [
  id,
  ...leb(payload.length),
  ...payload,
];
const vec = (items: readonly (readonly number[])[]): number[] => [
  ...leb(items.length),
  ...items.flat(),
];

/** One wrong (or right) module: each field departs from the matching module in one way. */
interface Spec {
  readonly memory?: { readonly shared: boolean; readonly maxPages: number } | null;
  readonly extraImport?: boolean;
  readonly exports?: readonly string[];
  readonly body?: readonly number[];
  readonly features?: readonly string[];
}

const I32_CONST_1_END = [0x41, 0x01, 0x0b];

/** A module of one function `() -> i32`, which imports a memory as `spec` says. */
function moduleBytes(spec: Spec = {}): Uint8Array {
  const memory = spec.memory === undefined ? { shared: true, maxPages: 1 } : spec.memory;
  const imports: number[][] = [];
  if (memory !== null) {
    imports.push([
      ...name('env'),
      ...name('memory'),
      0x02,
      memory.shared ? 0x03 : 0x01,
      0x01,
      ...leb(memory.maxPages),
    ]);
  }
  if (spec.extraImport === true) imports.push([...name('env'), ...name('trace'), 0x00, 0x01]);
  const importedFunctions = spec.extraImport === true ? 1 : 0;
  const exports = (spec.exports ?? ['answer']).map((n) => [
    ...name(n),
    0x00,
    ...leb(importedFunctions),
  ]);
  const body = [0x00, ...(spec.body ?? I32_CONST_1_END)];
  const features =
    spec.features === undefined
      ? []
      : section(0, [
          ...name('target_features'),
          ...vec(spec.features.map((f) => [0x2b, ...name(f)])),
        ]);
  return new Uint8Array([
    ...[0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00],
    ...section(
      1,
      vec([
        [0x60, 0x00, 0x01, 0x7f],
        [0x60, 0x00, 0x00],
      ]),
    ),
    ...section(2, vec(imports)),
    ...section(3, vec([[0x00]])),
    ...section(7, vec(exports)),
    ...section(10, vec([[...leb(body.length), ...body]])),
    ...features,
  ]);
}

/** The ABI the fixture modules are checked against: one export, one shared one-page memory. */
const abi = parseAbi(
  JSON.stringify({
    kind: 'kernel-abi',
    schemaVersion: 1,
    abiVersion: 1,
    module: {
      file: 'fixture.wasm',
      maxBytes: 1024,
      features: ['atomics', 'bulk-memory', 'simd128'],
    },
    imports: [{ module: 'env', name: 'memory', kind: 'memory', shared: true, maximumPages: 1 }],
    exports: [{ name: 'answer', kind: 'function', params: [], result: 'u32', doc: 'One.' }],
    status: { ok: 0 },
    layout: { name: 'fixture', version: 1 },
  }),
);

/** The finding codes of a module, with the first message for each, for readable failures. */
function codes(spec: Spec): string[] {
  return checkModule(moduleBytes(spec), abi).map((f) => `${f.code}: ${f.message}`);
}

const has = (code: FindingCode, text: string): unknown =>
  expect.arrayContaining([expect.stringMatching(new RegExp(`^${code}: .*${text}`))]);

test(
  'the module check refuses an extra import, a missing or unexpected export and a memory import of the wrong shape, and accepts the module that matches its ABI',
  { tags: ['security'] },
  () => {
    // Expected: the rules of M0 plan 7.3. The only import is env.memory, shared, with the declared
    // maximum; the exports are exactly abi.json's. Each fixture differs from the matching one in one way.
    expect(codes({})).toEqual([]);
    expect(codes({ extraImport: true })).toEqual([
      expect.stringMatching(/^import: unexpected import env\.trace \(function\)/),
    ]);
    expect(codes({ exports: [] })).toEqual([
      expect.stringMatching(/^export: missing export answer/),
    ]);
    expect(codes({ exports: ['answer', 'extra'] })).toEqual([
      expect.stringMatching(/^export: unexpected export extra/),
    ]);
    expect(codes({ memory: { shared: false, maxPages: 1 } })).toEqual(has('memory', 'not shared'));
    expect(codes({ memory: { shared: true, maxPages: 2 } })).toEqual(
      has('memory', 'maximum 2 pages'),
    );
    expect(codes({ memory: null })).toEqual(has('import', 'env\\.memory is missing'));
    expect(codes({ body: [0x42, 0x01, 0x0b] })).toEqual([
      expect.stringMatching(/^malformed: the engine does not validate/),
    ]);
  },
);

test(
  'the module check refuses a relaxed-SIMD instruction, any instruction or feature outside the allowed set, though the engine validates them',
  { tags: ['determinism'] },
  () => {
    // Expected: R4 WASM-03 and WASM-22. Relaxed SIMD may give different bytes on different processors,
    // and Node's own validator accepts it, so only the scan can refuse it. Plain SIMD stays allowed.
    const v128Zero = [0xfd, 0x0c, ...new Array<number>(16).fill(0)];
    const extractLane0 = [0xfd, 0x1b, 0x00];
    const relaxed = [...v128Zero, 0xfd, ...leb(0x101), ...extractLane0, 0x0b]; // i32x4.relaxed_trunc_f32x4_s
    const plain = [...v128Zero, ...extractLane0, 0x0b];
    const tailCall = [0x12, 0x00, 0x0b]; // return_call 0
    expect(WebAssembly.validate(moduleBytes({ body: relaxed }))).toBe(true);
    expect(WebAssembly.validate(moduleBytes({ body: tailCall }))).toBe(true);

    expect(codes({ body: plain })).toEqual([]);
    expect(codes({ body: relaxed })).toEqual([
      expect.stringMatching(/^feature: function 0: relaxed-SIMD instruction 0xFD 0x101/),
    ]);
    expect(codes({ body: tailCall })).toEqual([
      expect.stringMatching(/^feature: function 0: instruction 0x12 is outside/),
    ]);
    expect(codes({ features: ['simd128', 'relaxed-simd'] })).toEqual([
      expect.stringMatching(/^feature: target_features lists relaxed-simd/),
    ]);
  },
);
