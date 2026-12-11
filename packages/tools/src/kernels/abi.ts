/**
 * The kernel ABI file, `crates/kernels-wasm/abi.json`, read and checked once for the build, the module
 * checks and the generator.
 *
 * @remarks
 * Owns: the shape of `abi.json` (M0 plan 7.3, 3.8), reading it with every field checked, and the layout
 * hash: the first four bytes, read little-endian, of the SHA-256 of the layout's canonical text.
 * The canonical text is the `layout` object as JSON with keys sorted and no white space.
 * Does not own: checking a module against the ABI (`check-module.ts`); the generated TypeScript
 * (`gen-abi.ts`); the Rust constants that must equal it (`crates/kernels-wasm/src/exports.rs`).
 * Runs in: Node 24 and 26 only.
 *
 * @see docs/plans/M00-foundations.md sections 3.8 and 7.3
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The ABI file, relative to the repository root. */
export const ABI_PATH = 'crates/kernels-wasm/abi.json';

/** One exported function: every parameter and the result are `u32` (wasm `i32`), plan 7.3. */
export interface AbiFunction {
  readonly name: string;
  readonly kind: 'function';
  readonly params: readonly string[];
  readonly result: 'u32';
  readonly doc: string;
  readonly limit?: { readonly param: string; readonly max: number };
}

/** One exported global. */
export interface AbiGlobal {
  readonly name: string;
  readonly kind: 'global';
  readonly type: 'i32';
  readonly mutable: boolean;
  readonly doc: string;
}

/** The one import the module may have: a memory. */
export interface AbiMemoryImport {
  readonly module: string;
  readonly name: string;
  readonly kind: 'memory';
  readonly shared: boolean;
  readonly maximumPages: number;
}

/** A JSON value of the layout, kept as written so its canonical text can be hashed. */
export type LayoutValue = string | number | { readonly [key: string]: LayoutValue };

/** The parsed ABI file. */
export interface KernelAbi {
  readonly abiVersion: number;
  readonly module: {
    readonly file: string;
    readonly maxBytes: number;
    readonly features: readonly string[];
  };
  /** The one import, `imports[0]` of the file: the memory. */
  readonly memory: AbiMemoryImport;
  readonly exports: readonly (AbiFunction | AbiGlobal)[];
  readonly status: Readonly<Record<string, number>>;
  /** The layout object as written (hexadecimal strings stay strings). */
  readonly layout: Readonly<Record<string, LayoutValue>>;
}

/** Thrown when `abi.json` does not have the expected shape; the message names the field. */
export class AbiFileError extends Error {
  override readonly name = 'AbiFileError';
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function need(cond: boolean, field: string, what: string): asserts cond {
  if (!cond) throw new AbiFileError(`abi.json: ${field} ${what}`);
}

const isU32 = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 0xffff_ffff;

function readExport(e: unknown, i: number): AbiFunction | AbiGlobal {
  const at = `exports[${String(i)}]`;
  need(isRecord(e) && typeof e['name'] === 'string', at, 'needs a name');
  need(typeof e['doc'] === 'string', `${at}.doc`, 'must be a string');
  if (e['kind'] === 'function') {
    const params = e['params'];
    need(
      Array.isArray(params) && params.every((p) => typeof p === 'string'),
      `${at}.params`,
      'must be a list of names',
    );
    need(e['result'] === 'u32', `${at}.result`, 'must be "u32"');
    const limit = e['limit'];
    if (limit !== undefined) {
      need(
        isRecord(limit) &&
          typeof limit['param'] === 'string' &&
          params.includes(limit['param']) &&
          isU32(limit['max']),
        `${at}.limit`,
        'must name a parameter and a u32 maximum',
      );
      return {
        ...(e as unknown as AbiFunction),
        limit: { param: limit['param'], max: limit['max'] },
      };
    }
    return e as unknown as AbiFunction;
  }
  need(e['kind'] === 'global', `${at}.kind`, 'must be "function" or "global"');
  need(e['type'] === 'i32', `${at}.type`, 'must be "i32"');
  need(typeof e['mutable'] === 'boolean', `${at}.mutable`, 'must be a boolean');
  return e as unknown as AbiGlobal;
}

function checkLayoutValue(v: unknown, field: string): void {
  if (typeof v === 'string' && field === 'layout.name') {
    need(/^[a-z0-9-]+$/.test(v), field, 'must be lower case letters, digits and hyphens');
  } else if (typeof v === 'string') {
    need(/^0x[0-9A-F]+$/.test(v), field, 'must be an upper-case hexadecimal string such as "0x1F"');
  } else if (isRecord(v)) {
    for (const [k, inner] of Object.entries(v)) checkLayoutValue(inner, `${field}.${k}`);
  } else {
    need(
      isU32(v),
      field,
      'must be a u32, a hexadecimal string or an object of them (`name` is the one text field)',
    );
  }
}

/**
 * Parses the text of `abi.json`.
 *
 * @throws AbiFileError naming the first field that is wrong.
 */
export function parseAbi(text: string): KernelAbi {
  const doc: unknown = JSON.parse(text);
  need(isRecord(doc), 'the file', 'must be an object');
  need(
    doc['kind'] === 'kernel-abi' && doc['schemaVersion'] === 1,
    'kind',
    'must be "kernel-abi" v1',
  );
  need(isU32(doc['abiVersion']), 'abiVersion', 'must be a u32');
  const mod = doc['module'];
  need(
    isRecord(mod) &&
      typeof mod['file'] === 'string' &&
      isU32(mod['maxBytes']) &&
      Array.isArray(mod['features']) &&
      mod['features'].every((f) => typeof f === 'string'),
    'module',
    'needs file, maxBytes and features',
  );
  const imports = doc['imports'];
  need(Array.isArray(imports), 'imports', 'must be a list');
  for (const [i, imp] of imports.entries()) {
    need(
      isRecord(imp) &&
        typeof imp['module'] === 'string' &&
        typeof imp['name'] === 'string' &&
        imp['kind'] === 'memory' &&
        typeof imp['shared'] === 'boolean' &&
        isU32(imp['maximumPages']) &&
        imp['maximumPages'] <= 65_536,
      `imports[${String(i)}]`,
      'must be a memory with module, name, shared and maximumPages (at most 65,536)',
    );
  }
  need(imports.length === 1, 'imports', 'must hold exactly the memory (plan 7.3)');
  const exportsList = doc['exports'];
  need(Array.isArray(exportsList), 'exports', 'must be a list');
  const exports = exportsList.map(readExport);
  const names = exports.map((e) => e.name);
  need(new Set(names).size === names.length, 'exports', 'has a name twice');
  const status = doc['status'];
  need(
    isRecord(status) && Object.values(status).every(isU32),
    'status',
    'must map names to u32 codes',
  );
  const layout = doc['layout'];
  need(isRecord(layout), 'layout', 'must be an object');
  checkLayoutValue(layout, 'layout');
  return {
    abiVersion: doc['abiVersion'],
    module: mod as unknown as KernelAbi['module'],
    memory: imports[0] as AbiMemoryImport,
    exports,
    status: status as Record<string, number>,
    layout: layout as KernelAbi['layout'],
  };
}

/** Reads `abi.json` from the repository at `root`. */
export function readAbi(root: string): KernelAbi {
  return parseAbi(readFileSync(join(root, ABI_PATH), 'utf8'));
}

/** JSON with keys sorted at every depth and no white space: the layout's canonical text. */
export function canonicalJson(value: LayoutValue): string {
  if (typeof value !== 'object') return JSON.stringify(value);
  const entries = Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
}

/**
 * The layout hash of plan 3.8: the first four bytes of the SHA-256 of the canonical text, read as a
 * little-endian `u32`.
 */
export function layoutHash(abi: KernelAbi): number {
  const digest = createHash('sha256').update(canonicalJson(abi.layout)).digest();
  return new DataView(digest.buffer, digest.byteOffset, 4).getUint32(0, true);
}

/** Reads a layout number: a hexadecimal string or a plain number. */
export function layoutNumber(value: LayoutValue | undefined, field: string): number {
  if (typeof value === 'number') return value;
  need(
    typeof value === 'string' && value.startsWith('0x'),
    `layout.${field}`,
    'is missing or not a number',
  );
  return Number.parseInt(value.slice(2), 16);
}
