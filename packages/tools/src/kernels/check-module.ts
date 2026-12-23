/**
 * The mechanical checks on the built kernel module (R4 WASM-22; M0 plan 7.3, spike S-20).
 *
 * @remarks
 * Owns: reading a WebAssembly binary section by section, decoding every instruction of every function
 * body and constant expression, and comparing what it finds with `abi.json`: the import list is exactly
 * `env.memory`, shared, with the declared maximum; the export list and every export's type equal the
 * ABI; every instruction and every feature in the `target_features` section belongs to the allowed set
 * (relaxed SIMD, exception handling, tail calls, GC, memory64 and multiple memories are outside it);
 * the file is no larger than the ABI allows. The engine's own `WebAssembly.validate` runs as well.
 * Does not own: building the module or calling it (`build.ts`); the ABI file (`abi.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * Why a parser of our own: no validator that can restrict features is pinned in the repository, and
 * Node's validator accepts relaxed SIMD. This is the fallback that spike S-20 names. An opcode the
 * scanner does not know is a finding, never a skip, so a new feature fails closed.
 *
 * @see docs/plans/research/R4-rust-wasm-gpu-improvements.md WASM-03 and WASM-22
 */
import type { AbiFunction, AbiGlobal, KernelAbi } from './abi.ts';

/** The kind of a finding; each names the check that failed. */
export type FindingCode = 'malformed' | 'import' | 'memory' | 'export' | 'feature' | 'size';

/** One reason the module must not be used. */
export interface ModuleFinding {
  readonly code: FindingCode;
  readonly message: string;
}

/** Stops decoding: the module is malformed, or holds something outside the allowed set. */
class Stop extends Error {
  readonly code: FindingCode;
  constructor(code: FindingCode, message: string) {
    super(message);
    this.code = code;
  }
}

const hex = (n: number): string => `0x${n.toString(16).toUpperCase().padStart(2, '0')}`;

/** A cursor over the bytes of a module. */
class Reader {
  pos: number;
  readonly bytes: Uint8Array;
  readonly end: number;
  constructor(bytes: Uint8Array, start: number, end: number) {
    this.bytes = bytes;
    this.pos = start;
    this.end = end;
  }

  get atEnd(): boolean {
    return this.pos >= this.end;
  }

  u8(): number {
    const b = this.pos < this.end ? this.bytes[this.pos] : undefined;
    if (b === undefined) throw new Stop('malformed', `unexpected end at byte ${String(this.pos)}`);
    this.pos++;
    return b;
  }

  /** An unsigned LEB128 of at most 32 bits. */
  u32(): number {
    let result = 0;
    let shift = 0;
    for (;;) {
      const b = this.u8();
      if (shift === 28 && b > 0x0f)
        throw new Stop('malformed', `u32 too large at byte ${String(this.pos - 1)}`);
      result += (b & 0x7f) * 2 ** shift;
      if ((b & 0x80) === 0) return result;
      shift += 7;
    }
  }

  /** Skips a signed LEB128 of at most `bits` bits. */
  skipSigned(bits: number): void {
    const max = Math.ceil(bits / 7);
    for (let i = 0; i < max; i++) if ((this.u8() & 0x80) === 0) return;
    throw new Stop('malformed', `signed integer too long at byte ${String(this.pos)}`);
  }

  skip(n: number): void {
    if (this.pos + n > this.end)
      throw new Stop('malformed', `unexpected end at byte ${String(this.pos)}`);
    this.pos += n;
  }

  name(): string {
    const n = this.u32();
    const start = this.pos;
    this.skip(n);
    return new TextDecoder('utf-8', { fatal: true }).decode(this.bytes.subarray(start, start + n));
  }
}

/** Value types of the allowed set: i32, i64, f32, f64, v128, funcref, externref. */
const VALTYPES = new Set([0x7f, 0x7e, 0x7d, 0x7c, 0x7b, 0x70, 0x6f]);
const VALTYPE_NAMES: Readonly<Record<number, string>> = {
  0x7f: 'i32',
  0x7e: 'i64',
  0x7d: 'f32',
  0x7c: 'f64',
  0x7b: 'v128',
};

function valtype(r: Reader): number {
  const t = r.u8();
  if (!VALTYPES.has(t))
    throw new Stop('feature', `value type ${hex(t)} is outside the allowed feature set`);
  return t;
}

interface Limits {
  readonly min: number;
  readonly max: number | null;
  readonly shared: boolean;
}

function limits(r: Reader): Limits {
  const flags = r.u8();
  if (flags > 0x03) {
    throw new Stop(
      'feature',
      `limits flags ${hex(flags)}: memory64 or another feature outside the allowed set`,
    );
  }
  const min = r.u32();
  const max = (flags & 0x01) !== 0 ? r.u32() : null;
  return { min, max, shared: (flags & 0x02) !== 0 };
}

/** A memory argument; the multi-memory form (alignment bit 6) is outside the allowed set. */
function memarg(r: Reader): void {
  const align = r.u32();
  if (align >= 0x40)
    throw new Stop('feature', 'a memory instruction names a second memory (multiple memories)');
  r.u32();
}

function blocktype(r: Reader): void {
  const b = r.bytes[r.pos];
  if (b === 0x40 || (b !== undefined && VALTYPES.has(b))) {
    r.pos++;
    return;
  }
  r.skipSigned(33);
}

/** Relaxed SIMD: the `0xFD` sub-opcodes 0x100 to 0x113. Its results differ between processors (WASM-03). */
const RELAXED_SIMD_FIRST = 0x100;
const RELAXED_SIMD_LAST = 0x113;

/** One `0xFD` (SIMD) instruction's immediates, after its sub-opcode. */
function simd(r: Reader, sub: number): void {
  if (sub >= RELAXED_SIMD_FIRST && sub <= RELAXED_SIMD_LAST) {
    throw new Stop(
      'feature',
      `relaxed-SIMD instruction 0xFD ${hex(sub)} (banned: results differ between processors)`,
    );
  }
  if (sub <= 11 || sub === 92 || sub === 93) {
    memarg(r);
    return;
  } // loads, store, load_zero
  if (sub === 12 || sub === 13) {
    r.skip(16);
    return;
  } // v128.const, i8x16.shuffle
  if (sub >= 21 && sub <= 34) {
    r.skip(1);
    return;
  } // extract_lane, replace_lane
  if (sub >= 84 && sub <= 91) {
    memarg(r); // load_lane, store_lane
    r.skip(1);
    return;
  }
  if (sub <= 255) return; // every other SIMD instruction has no immediate
  throw new Stop('feature', `SIMD instruction 0xFD ${hex(sub)} is outside the allowed feature set`);
}

/** One `0xFC` instruction: saturating truncation, bulk memory and table operations. */
function misc(r: Reader, sub: number): void {
  if (sub <= 7) return; // trunc_sat
  switch (sub) {
    case 8: // memory.init
      r.u32();
      memoryIndexZero(r);
      return;
    case 9: // data.drop
    case 13: // elem.drop
    case 15: // table.grow
    case 16: // table.size
    case 17: // table.fill
      r.u32();
      return;
    case 10: // memory.copy
      memoryIndexZero(r);
      memoryIndexZero(r);
      return;
    case 11: // memory.fill
      memoryIndexZero(r);
      return;
    case 12: // table.init
    case 14: // table.copy
      r.u32();
      r.u32();
      return;
    default:
      throw new Stop('feature', `instruction 0xFC ${hex(sub)} is outside the allowed feature set`);
  }
}

/** One `0xFE` (threads) instruction: the linker's start code initialises the shared data with these. */
function atomic(r: Reader, sub: number): void {
  if (sub === 3) {
    memoryIndexZero(r);
    return;
  } // atomic.fence
  if (sub <= 2 || (sub >= 0x10 && sub <= 0x4e)) {
    memarg(r);
    return;
  }
  throw new Stop(
    'feature',
    `atomic instruction 0xFE ${hex(sub)} is outside the allowed feature set`,
  );
}

function memoryIndexZero(r: Reader): void {
  if (r.u8() !== 0)
    throw new Stop('feature', 'an instruction names a second memory (multiple memories)');
}

/**
 * Decodes instructions until the `end` that closes the expression. Every opcode is matched against the
 * allowed set: MVP, sign extension, saturating truncation, bulk memory, reference types, multi-value,
 * SIMD without relaxed SIMD, and atomics.
 */
function scanExpression(r: Reader): void {
  let depth = 1;
  while (depth > 0) {
    const op = r.u8();
    if (op === 0x02 || op === 0x03 || op === 0x04) {
      blocktype(r);
      depth++;
    } else if (op === 0x0b) {
      depth--;
    } else if (
      op === 0x00 ||
      op === 0x01 ||
      op === 0x05 ||
      op === 0x0f ||
      op === 0x1a ||
      op === 0x1b ||
      op === 0xd1
    ) {
      // no immediate
    } else if (
      op === 0x0c ||
      op === 0x0d ||
      op === 0x10 ||
      (op >= 0x20 && op <= 0x26) ||
      op === 0xd2
    ) {
      r.u32(); // label, function, local, global or table index
    } else if (op === 0x0e) {
      const n = r.u32();
      for (let i = 0; i <= n; i++) r.u32();
    } else if (op === 0x11) {
      r.u32();
      r.u32();
    } else if (op === 0x1c) {
      const n = r.u32();
      for (let i = 0; i < n; i++) valtype(r);
    } else if (op >= 0x28 && op <= 0x3e) {
      memarg(r);
    } else if (op === 0x3f || op === 0x40) {
      memoryIndexZero(r);
    } else if (op === 0x41) {
      r.skipSigned(32);
    } else if (op === 0x42) {
      r.skipSigned(64);
    } else if (op === 0x43) {
      r.skip(4);
    } else if (op === 0x44) {
      r.skip(8);
    } else if (op >= 0x45 && op <= 0xc4) {
      // numeric instructions, sign extension included: no immediate
    } else if (op === 0xd0) {
      const t = r.u8();
      if (t !== 0x70 && t !== 0x6f)
        throw new Stop('feature', `ref.null of type ${hex(t)} is outside the allowed set`);
    } else if (op === 0xfc) {
      misc(r, r.u32());
    } else if (op === 0xfd) {
      simd(r, r.u32());
    } else if (op === 0xfe) {
      atomic(r, r.u32());
    } else {
      throw new Stop(
        'feature',
        `instruction ${hex(op)} is outside the allowed feature set (exception handling, tail calls, GC or unknown)`,
      );
    }
  }
}

interface Import {
  readonly module: string;
  readonly name: string;
  readonly kind: number;
  readonly memory: Limits | null;
  readonly globalType: { readonly type: number; readonly mutable: boolean } | null;
  readonly typeIndex: number | null;
}

/** What the checks need from a parsed module. */
interface ModuleFacts {
  readonly types: { readonly params: readonly number[]; readonly results: readonly number[] }[];
  readonly imports: Import[];
  readonly functionTypes: number[]; // type index of every function, imported first
  readonly globals: { readonly type: number; readonly mutable: boolean }[]; // imported first
  definedMemories: number;
  readonly exports: { readonly name: string; readonly kind: number; readonly index: number }[];
  readonly features: string[]; // the used features of the target_features section
  readonly findings: ModuleFinding[]; // findings met while decoding function bodies
}

const KIND_NAMES = ['function', 'table', 'memory', 'global', 'tag'] as const;

function parseModule(bytes: Uint8Array): ModuleFacts {
  const r = new Reader(bytes, 0, bytes.length);
  const header = [0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00];
  for (const b of header)
    if (r.u8() !== b) throw new Stop('malformed', 'not a WebAssembly 1 binary');
  const facts: ModuleFacts = {
    types: [],
    imports: [],
    functionTypes: [],
    globals: [],
    definedMemories: 0,
    exports: [],
    features: [],
    findings: [],
  };
  while (!r.atEnd) {
    const id = r.u8();
    const size = r.u32();
    const s = new Reader(bytes, r.pos, r.pos + size);
    if (s.end > bytes.length)
      throw new Stop('malformed', `section ${String(id)} runs past the end`);
    r.pos = s.end;
    parseSection(id, s, facts);
    if (s.pos !== s.end)
      throw new Stop(
        'malformed',
        `section ${String(id)} has ${String(s.end - s.pos)} bytes left over`,
      );
  }
  return facts;
}

function parseSection(id: number, s: Reader, facts: ModuleFacts): void {
  switch (id) {
    case 0: {
      const name = s.name();
      if (name === 'target_features') {
        for (let n = s.u32(); n > 0; n--) {
          const prefix = s.u8();
          const feature = s.name();
          if (prefix === 0x2b || prefix === 0x3d) facts.features.push(feature); // '+' used, '=' required
        }
      } else {
        s.pos = s.end; // name, producers and other custom sections carry no code
      }
      return;
    }
    case 1:
      for (let n = s.u32(); n > 0; n--) {
        const form = s.u8();
        if (form !== 0x60)
          throw new Stop('feature', `type form ${hex(form)} (GC types) is outside the allowed set`);
        const params = Array.from({ length: s.u32() }, () => valtype(s));
        const results = Array.from({ length: s.u32() }, () => valtype(s));
        facts.types.push({ params, results });
      }
      return;
    case 2:
      for (let n = s.u32(); n > 0; n--) {
        const module = s.name();
        const name = s.name();
        const kind = s.u8();
        let memory: Limits | null = null;
        let globalType: Import['globalType'] = null;
        let typeIndex: number | null = null;
        if (kind === 0) {
          typeIndex = s.u32();
          facts.functionTypes.push(typeIndex);
        } else if (kind === 1) {
          valtype(s);
          limits(s);
        } else if (kind === 2) {
          memory = limits(s);
        } else if (kind === 3) {
          globalType = { type: valtype(s), mutable: s.u8() === 1 };
          facts.globals.push(globalType);
        } else {
          throw new Stop(
            'feature',
            `import ${module}.${name} of kind ${hex(kind)} (tags) is outside the allowed set`,
          );
        }
        facts.imports.push({ module, name, kind, memory, globalType, typeIndex });
      }
      return;
    case 3:
      for (let n = s.u32(); n > 0; n--) facts.functionTypes.push(s.u32());
      return;
    case 4:
      for (let n = s.u32(); n > 0; n--) {
        valtype(s);
        limits(s);
      }
      return;
    case 5:
      for (let n = s.u32(); n > 0; n--) {
        limits(s);
        facts.definedMemories++;
      }
      return;
    case 6:
      for (let n = s.u32(); n > 0; n--) {
        facts.globals.push({ type: valtype(s), mutable: s.u8() === 1 });
        scanExpression(s);
      }
      return;
    case 7:
      for (let n = s.u32(); n > 0; n--)
        facts.exports.push({ name: s.name(), kind: s.u8(), index: s.u32() });
      return;
    case 8:
      s.u32();
      return;
    case 9:
      for (let n = s.u32(); n > 0; n--) elementSegment(s);
      return;
    case 10: {
      const imported = facts.imports.filter((i) => i.kind === 0).length;
      for (let n = s.u32(), i = 0; i < n; i++) {
        const size = s.u32();
        const body = new Reader(s.bytes, s.pos, s.pos + size);
        s.skip(size);
        try {
          for (let groups = body.u32(); groups > 0; groups--) {
            body.u32();
            valtype(body);
          }
          scanExpression(body);
          if (!body.atEnd) throw new Stop('malformed', 'bytes after the final end');
        } catch (error) {
          if (!(error instanceof Stop)) throw error;
          facts.findings.push({
            code: error.code,
            message: `function ${String(imported + i)}: ${error.message}`,
          });
        }
      }
      return;
    }
    case 11:
      for (let n = s.u32(); n > 0; n--) {
        const flags = s.u32();
        if (flags === 2) memoryIndexZero(s);
        if (flags === 0 || flags === 2) scanExpression(s);
        else if (flags !== 1) throw new Stop('malformed', `data segment flags ${String(flags)}`);
        s.skip(s.u32());
      }
      return;
    case 12:
      s.u32();
      return;
    case 13:
      throw new Stop('feature', 'a tag section (exception handling) is outside the allowed set');
    default:
      throw new Stop('malformed', `unknown section id ${String(id)}`);
  }
}

function elementSegment(s: Reader): void {
  const flags = s.u32();
  if (flags > 7) throw new Stop('malformed', `element segment flags ${String(flags)}`);
  const explicitTable = flags === 2 || flags === 6;
  const active = (flags & 0x01) === 0;
  const usesExpressions = (flags & 0x04) !== 0;
  if (explicitTable) s.u32();
  if (active) scanExpression(s);
  if (!active || explicitTable) {
    if (usesExpressions) valtype(s);
    else if (s.u8() !== 0x00) throw new Stop('malformed', 'element kind');
  }
  for (let n = s.u32(); n > 0; n--) {
    if (usesExpressions) scanExpression(s);
    else s.u32();
  }
}

const describeType = (t: {
  readonly params: readonly number[];
  readonly results: readonly number[];
}): string =>
  `(${t.params.map((p) => VALTYPE_NAMES[p] ?? hex(p)).join(', ')}) -> (${t.results
    .map((p) => VALTYPE_NAMES[p] ?? hex(p))
    .join(', ')})`;

function checkFunctionExport(facts: ModuleFacts, index: number, want: AbiFunction): string | null {
  const typeIndex = facts.functionTypes[index];
  const type = typeIndex === undefined ? undefined : facts.types[typeIndex];
  if (type === undefined)
    return `export ${want.name} names function ${String(index)}, which has no type`;
  const ok =
    type.params.length === want.params.length &&
    type.params.every((p) => p === 0x7f) &&
    type.results.length === 1 &&
    type.results[0] === 0x7f;
  if (ok) return null;
  const expected = `(${want.params.map(() => 'i32').join(', ')}) -> (i32)`;
  return `export ${want.name} has type ${describeType(type)}, abi.json says ${expected}`;
}

function checkGlobalExport(facts: ModuleFacts, index: number, want: AbiGlobal): string | null {
  const g = facts.globals[index];
  if (g === undefined)
    return `export ${want.name} names global ${String(index)}, which does not exist`;
  if (g.type !== 0x7f || g.mutable !== want.mutable) {
    return `export ${want.name} is ${g.mutable ? 'mutable' : 'immutable'} ${VALTYPE_NAMES[g.type] ?? hex(g.type)}, abi.json says ${want.mutable ? 'mutable' : 'immutable'} i32`;
  }
  return null;
}

/**
 * Checks a module against the ABI.
 *
 * @param bytes - The module file.
 * @param abi - The parsed `abi.json`.
 * @param validate - The engine's validator; `WebAssembly.validate` by default.
 * @returns Every finding; an empty list means the module may ship. Decoding stops at the first
 * malformed or disallowed construct outside a function body; inside bodies each function is reported.
 */
export function checkModule(
  bytes: Uint8Array,
  abi: KernelAbi,
  validate: (bytes: Uint8Array) => boolean = (b) => WebAssembly.validate(b),
): ModuleFinding[] {
  const findings: ModuleFinding[] = [];
  if (bytes.length > abi.module.maxBytes) {
    findings.push({
      code: 'size',
      message: `the module has ${String(bytes.length)} bytes, above the limit of ${String(abi.module.maxBytes)}`,
    });
  }
  if (!validate(bytes))
    findings.push({ code: 'malformed', message: 'the engine does not validate the module' });
  let facts: ModuleFacts;
  try {
    facts = parseModule(bytes);
  } catch (error) {
    if (!(error instanceof Stop)) throw error;
    return [...findings, { code: error.code, message: error.message }];
  }
  findings.push(...facts.findings);

  const allowed = new Set(abi.module.features);
  for (const feature of facts.features) {
    if (!allowed.has(feature)) {
      findings.push({
        code: 'feature',
        message: `target_features lists ${feature}, which is outside the allowed set`,
      });
    }
  }

  const want = abi.memory;
  let memoryFound = false;
  for (const imp of facts.imports) {
    if (
      imp.module === want.module &&
      imp.name === want.name &&
      imp.kind === 2 &&
      imp.memory !== null
    ) {
      memoryFound = true;
      const m = imp.memory;
      if (m.shared !== want.shared) {
        findings.push({
          code: 'memory',
          message: `${want.module}.${want.name} is ${m.shared ? '' : 'not '}shared; abi.json says ${want.shared ? '' : 'not '}shared`,
        });
      }
      if (m.max !== want.maximumPages) {
        findings.push({
          code: 'memory',
          message: `${want.module}.${want.name} has maximum ${String(m.max ?? 'none')} pages; abi.json says ${String(want.maximumPages)}`,
        });
      }
    } else {
      findings.push({
        code: 'import',
        message: `unexpected import ${imp.module}.${imp.name} (${KIND_NAMES[imp.kind] ?? hex(imp.kind)})`,
      });
    }
  }
  if (!memoryFound)
    findings.push({
      code: 'import',
      message: `the memory import ${want.module}.${want.name} is missing`,
    });
  if (facts.definedMemories > 0)
    findings.push({ code: 'memory', message: 'the module defines its own memory' });

  const wanted = new Map(abi.exports.map((e) => [e.name, e]));
  const seen = new Set<string>();
  for (const e of facts.exports) {
    const spec = wanted.get(e.name);
    seen.add(e.name);
    if (spec === undefined) {
      findings.push({
        code: 'export',
        message: `unexpected export ${e.name} (${KIND_NAMES[e.kind] ?? hex(e.kind)})`,
      });
      continue;
    }
    const kind = spec.kind === 'function' ? 0 : 3;
    if (e.kind !== kind) {
      findings.push({
        code: 'export',
        message: `export ${e.name} is a ${KIND_NAMES[e.kind] ?? hex(e.kind)}; abi.json says ${spec.kind}`,
      });
      continue;
    }
    const problem =
      spec.kind === 'function'
        ? checkFunctionExport(facts, e.index, spec)
        : checkGlobalExport(facts, e.index, spec);
    if (problem !== null) findings.push({ code: 'export', message: problem });
  }
  for (const name of wanted.keys()) {
    if (!seen.has(name)) findings.push({ code: 'export', message: `missing export ${name}` });
  }
  return findings;
}
