/**
 * Generates the TypeScript side of the kernel ABI, `packages/terrain/src/kernels/abi.generated.ts`, from
 * `crates/kernels-wasm/abi.json` (M0 plan 2.5, 7.2, 7.3).
 *
 * @remarks
 * Owns: the text of the generated file: the ABI version, the layout identity (magic, version, hash),
 * the layout numbers of plan 3.8, the status codes, the counter slots, the export limits, the export
 * name list and the `KernelExports` type. Writing it, or with `check` comparing it with the file on
 * disk, so a stale generated file fails `pnpm check`.
 * Does not own: the ABI (`abi.json`); the loader and memory plan that use the constants (T12).
 * Runs in: Node 24 and 26 only.
 *
 * The output is formatted as Prettier would leave it (hexadecimal in lower case), so the format
 * check passes on it unchanged.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ABI_PATH, layoutHash, layoutNumber, type KernelAbi, type LayoutValue } from './abi.ts';

/** The generated file, relative to the repository root. */
export const GENERATED_PATH = 'packages/terrain/src/kernels/abi.generated.ts';

const hex = (n: number, width = 0): string => `0x${n.toString(16).padStart(width, '0')}`;

/** A layout object rendered as a TypeScript `as const` literal: numbers in hexadecimal where written so. */
function renderObject(value: Readonly<Record<string, LayoutValue>>, indent: string): string {
  const lines = Object.entries(value).map(([key, v]) => {
    let text: string;
    if (typeof v === 'object') text = renderObject(v, `${indent}  `);
    else if (typeof v === 'string')
      text = v.startsWith('0x') ? hex(layoutNumber(v, key)) : `'${v}'`;
    else text = String(v);
    return `${indent}  ${key}: ${text},`;
  });
  return `{\n${lines.join('\n')}\n${indent}}`;
}

/** The text of the generated file. */
export function renderAbi(abi: KernelAbi): string {
  const memory = abi.memory;
  const functions = abi.exports.filter((e) => e.kind === 'function');
  const globals = abi.exports.filter((e) => e.kind === 'global');
  const members = [
    ...functions.map(
      (f) =>
        `  /** ${f.doc} */\n  ${f.name}(${f.params.map((p) => `${p}: number`).join(', ')}): number;`,
    ),
    ...globals.map(
      (g) =>
        `  /** ${g.doc} */\n  readonly ${g.name}: { ${g.mutable ? '' : 'readonly '}value: number };`,
    ),
  ];
  const statusLines = Object.entries(abi.status).map(([k, v]) => `  ${k}: ${String(v)},`);
  const limitLines = functions.flatMap((f) =>
    f.limit === undefined ? [] : [`  ${f.name}: ${String(f.limit.max)},`],
  );
  const names = abi.exports.map((e) => `  '${e.name}',`);
  return `// GENERATED: by \`pnpm kernels:build\` (packages/tools/src/kernels/gen-abi.ts) from ${ABI_PATH}. Edit the JSON, not this file.

/** ABI version of the export list; \`abi_version()\` of the module returns it. */
export const ABI_VERSION = ${String(abi.abiVersion)};

/** Layout hash: the first four bytes, little-endian, of the SHA-256 of the layout's canonical text. */
export const LAYOUT_HASH = ${hex(layoutHash(abi), 8)};

/** Pages of the shared memory the module may import at most (64 KiB each). */
export const MEMORY_MAX_PAGES = ${String(memory.maximumPages)};

/** The spike memory layout of M0 plan 3.8: byte offsets and sizes. */
export const LAYOUT = ${renderObject(abi.layout, '')} as const;

/** Status codes of the exports; a status other than 0 is also in the context block's \`lastError\`. */
export const STATUS = {
${statusLines.join('\n')}
} as const;

/** The largest count each export accepts; a larger one returns \`STATUS.countAboveLimit\`. */
export const LIMITS = {
${limitLines.join('\n')}
} as const;

/** Every export of the module, in \`abi.json\` order; the build fails on any other. */
export const EXPORT_NAMES = [
${names.join('\n')}
] as const;

/** The module's exports. All arguments are byte offsets or counts, and every result is a \`u32\`. */
export interface KernelExports {
${members.join('\n')}
}
`;
}

/**
 * Writes the generated file, or with `check` compares it.
 *
 * @returns Lines to print and the exit status (1 when `check` finds the file stale).
 */
export function generateAbi(
  root: string,
  abi: KernelAbi,
  check: boolean,
): { output: string[]; status: number } {
  const path = join(root, GENERATED_PATH);
  const text = renderAbi(abi);
  const current = existsSync(path) ? readFileSync(path, 'utf8') : null;
  if (current === text) return { output: [`gen-abi: ${GENERATED_PATH} is current`], status: 0 };
  if (check) {
    return {
      output: [`gen-abi: ${GENERATED_PATH} is stale; run \`pnpm kernels:build\` and commit it`],
      status: 1,
    };
  }
  writeFileSync(path, text);
  return { output: [`gen-abi: wrote ${GENERATED_PATH}`], status: 0 };
}
