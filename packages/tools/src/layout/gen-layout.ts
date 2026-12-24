/**
 * `pnpm tools layout:gen [--check]`: the constants of the shared memory layout for TypeScript and for
 * Rust, and its format page, from one descriptor (M2 plan 3.5; IMP-03).
 *
 * @remarks
 * Owns: the text of the three generated files and the layout hash.
 * Does not own: the layout (`packages/domain/src/layout/terrain-regions.layout.ts`); comparing the hash
 * at attach (`packages/terrain/src/kernels/load.ts`).
 * Runs in: Node 24 and 26 only.
 *
 * The hash is the first four bytes, read little-endian, of the SHA-256 of the descriptor as JSON with
 * sorted keys, without its texts for people. Test: `gen-layout.test.ts`.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  fieldOffsets,
  layoutFaults,
  regionOffsets,
  TERRAIN_LAYOUT,
  type LayoutSpec,
} from '@miltiadis/domain/layout';

const TS_PATH = 'packages/domain/src/layout/terrain-regions.generated.ts';
const RUST_PATH = 'crates/tk-core/src/layout_gen.rs';
const DOC_PATH = 'docs/formats/memory-layout-v2.md';
const SOURCE = 'packages/domain/src/layout/terrain-regions.layout.ts';
const GENERATED = `// GENERATED: by \`pnpm tools layout:gen\` (packages/tools/src/layout/gen-layout.ts) from ${SOURCE}.`;

/** JSON with sorted keys and without `doc` and `writer`, which change nothing for the code. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (typeof value !== 'object' || value === null) return JSON.stringify(value);
  const entries = Object.entries(value)
    .filter(([key]) => key !== 'doc' && key !== 'writer')
    .toSorted(([a], [b]) => (a < b ? -1 : 1));
  return `{${entries.map(([key, inner]) => `${JSON.stringify(key)}:${canonical(inner)}`).join(',')}}`;
}

/** The hash that the module and the header of the memory carry. */
export const layoutHashOf = (layout: LayoutSpec): number =>
  createHash('sha256').update(canonical(layout)).digest().readUInt32LE(0);

const fixedBytes = (layout: LayoutSpec): number =>
  layout.regions.reduce((sum, region) => sum + region.bytes, 0);

const hex = (n: number): string => `0x${n.toString(16)}`;
const upper = (name: string): string => name.replaceAll(/([A-Z])/g, '_$1').toUpperCase();
const snake = (name: string): string => upper(name).toLowerCase();

function typescript(layout: LayoutSpec, hash: number): string {
  const at = regionOffsets(layout);
  const regions = layout.regions.map(
    (r) =>
      `  /** ${r.doc} */\n  ${r.name}: { offset: ${hex(at[r.name] ?? 0)}, bytes: ${hex(r.bytes)} },`,
  );
  const parts = layout.parts.map(
    (p) =>
      `  /** ${p.of}: ${p.doc} */\n  ${p.name}: { offset: ${hex((at[p.region] ?? 0) + p.at)}, count: ${String(p.count)} },`,
  );
  const records = layout.records.map((record) => {
    const offsets = fieldOffsets(record);
    const fields = record.fields.map(
      (f) =>
        `  /** ${f.type}${f.count === undefined ? '' : ` x ${String(f.count)}`}: ${f.doc}. */\n  ${f.name}: ${hex(offsets[f.name] ?? 0)},`,
    );
    return `/** ${record.doc} Byte offsets of the fields; \`BYTES\` is the size. */\nexport const ${upper(record.name).slice(1)} = {\n  BYTES: ${hex(record.bytes)},\n${fields.join('\n')}\n} as const;`;
  });
  const numbers = Object.entries(layout.numbers).map(
    ([name, n]) => `  /** ${n.doc}. */\n  ${name}: ${hex(n.value)},`,
  );
  const counters = Object.entries(layout.counters).map(
    ([name, slot]) => `  ${name}: ${String(slot)},`,
  );
  return `${GENERATED}

/** Version of the layout. */
export const LAYOUT_VERSION = ${String(layout.version)};
/** First word of the header. */
export const LAYOUT_MAGIC = ${hex(layout.magic)};
/** Hash of the layout: the module and the memory must carry the same. */
export const LAYOUT_HASH = ${hex(hash)};

/** The regions of the fixed part: byte offset and size. */
export const REGIONS = {
${regions.join('\n')}
} as const;

/** Bytes of the fixed part; the tile pool starts here. */
export const FIXED_BYTES = ${hex(fixedBytes(layout))};

/** The arrays inside the regions: byte offset in the memory and number of elements. */
export const PARTS = {
${parts.join('\n')}
} as const;

${records.join('\n\n')}

/** Other sizes and offsets. */
export const SIZES = {
${numbers.join('\n')}
} as const;

/** Slots of the operation counters. */
export const COUNTERS = {
${counters.join('\n')}
} as const;
`;
}

function rust(layout: LayoutSpec, hash: number): string {
  const at = regionOffsets(layout);
  const constant = (name: string, value: number, doc: string): string =>
    `/// ${doc}\npub const ${name}: u32 = ${hex(value)};`;
  const lines = [
    constant('LAYOUT_VERSION', layout.version, 'Version of the layout.'),
    constant(
      'LAYOUT_HASH',
      hash,
      'Hash of the layout: the module and the memory must carry the same.',
    ),
    ...layout.regions.flatMap((r) => [
      constant(`REGION_${upper(r.name)}`, at[r.name] ?? 0, `Offset of a region. ${r.doc}`),
      constant(`REGION_${upper(r.name)}_BYTES`, r.bytes, 'Bytes of that region.'),
    ]),
    ...layout.parts.map((p) =>
      constant(
        upper(p.name),
        (at[p.region] ?? 0) + p.at,
        `Offset of ${String(p.count)} x ${p.of}. ${p.doc}`,
      ),
    ),
    ...Object.entries(layout.numbers).map(([name, n]) =>
      constant(upper(name), n.value, `${n.doc}.`),
    ),
    ...Object.entries(layout.counters).map(([name, slot]) =>
      constant(`COUNTER_${upper(name)}`, slot, 'Slot of a counter.'),
    ),
  ];
  const records = layout.records.map((record) => {
    const fields = record.fields.map(
      (f) =>
        `    /// ${f.doc}.\n    pub ${snake(f.name)}: ${f.count === undefined ? f.type : `[${f.type}; ${String(f.count)}]`},`,
    );
    return `/// ${record.doc}\n#[repr(C)]\npub struct ${record.name} {\n${fields.join('\n')}\n}\nconst _: () = assert!(core::mem::size_of::<${record.name}>() == ${hex(record.bytes)});`;
  });
  return `${GENERATED}
//! The shared memory layout of \`docs/formats/memory-layout-v2.md\`. Offsets and sizes are in bytes.

${lines.join('\n')}

${records.join('\n\n')}
`;
}

function page(layout: LayoutSpec, hash: number): string {
  const at = regionOffsets(layout);
  const row = (...cells: string[]): string => `| ${cells.join(' | ')} |`;
  const regions = layout.regions.map((r) =>
    row(`\`${hex(at[r.name] ?? 0)}\``, `\`${hex(r.bytes)}\``, `\`${r.name}\``, r.writer, r.doc),
  );
  const parts = layout.parts.map((p) =>
    row(
      `\`${hex((at[p.region] ?? 0) + p.at)}\``,
      `\`${p.name}\``,
      `${p.of} x ${p.count.toLocaleString('en')}`,
      p.writer,
      p.doc,
    ),
  );
  const records = layout.records.map((record) => {
    const offsets = fieldOffsets(record);
    const fields = record.fields.map((f) =>
      row(
        String(offsets[f.name] ?? 0),
        `${f.type}${f.count === undefined ? '' : ` x ${String(f.count)}`}`,
        `\`${f.name}\``,
        f.doc,
      ),
    );
    return `### ${record.name}, ${record.bytes.toLocaleString('en')} bytes\n\n${record.doc}\n\n| Offset | Type | Field | Meaning |\n|---|---|---|---|\n${fields.join('\n')}`;
  });
  const numbers = Object.entries(layout.numbers).map(([name, n]) =>
    row(`\`${name}\``, n.value.toLocaleString('en'), n.doc),
  );
  const counters = Object.entries(layout.counters).map(([name, slot]) =>
    row(String(slot), `\`${name}\``),
  );
  return `# Format: shared memory layout (version ${String(layout.version)})

The one shared \`WebAssembly.Memory\` of the terrain kernels: a fixed part of ${String(fixedBytes(layout) / (1024 * 1024))} MiB, then the tile pool and the work heap.

<!-- GENERATED: by \`pnpm tools layout:gen\` from ${SOURCE}. -->

| | |
|---|---|
| Where | Memory only; no file holds it |
| Hash | \`${hex(hash)}\`; a module or a memory with another is refused at attach |
| Source | [terrain-regions.layout.ts](../../${SOURCE}) |
| Plan | [M2 plan 3.5](../plans/M02-terrain-analysis.md) |

The tile pool starts where the fixed part ends and the work heap where the pool ends. Their sizes follow the memory class and stand in the header.

## Regions

| Offset | Bytes | Region | Writer | Content |
|---|---|---|---|---|
${regions.join('\n')}

## Parts

| Offset | Part | Elements | Writer | Content |
|---|---|---|---|---|
${parts.join('\n')}

## Records

${records.join('\n\n')}

## Numbers

| Name | Value | Meaning |
|---|---|---|
${numbers.join('\n')}

## Counters

| Slot | Name |
|---|---|
${counters.join('\n')}
`;
}

/** The generated files, by path from the root of the repository. */
export function layoutFiles(layout: LayoutSpec = TERRAIN_LAYOUT): Readonly<Record<string, string>> {
  const faults = layoutFaults(layout);
  if (faults.length > 0) throw new Error(`layout:gen: ${faults.join('; ')}`);
  const hash = layoutHashOf(layout);
  return {
    [TS_PATH]: typescript(layout, hash),
    [RUST_PATH]: rust(layout, hash),
    [DOC_PATH]: page(layout, hash),
  };
}

/** The generated files that differ from what the generator writes. */
export const staleLayoutFiles = (root: string): string[] =>
  Object.entries(layoutFiles())
    .filter(([path, text]) => {
      try {
        return readFileSync(join(root, path), 'utf8') !== text;
      } catch {
        return true;
      }
    })
    .map(([path]) => path);

/** Writes the files, or with `--check` names those that are out of date; the exit status. */
export function runGenLayout(root: string, args: readonly string[]): number {
  if (args.includes('--check')) {
    const stale = staleLayoutFiles(root);
    for (const path of stale) console.error(`layout:gen: ${path} is out of date`);
    return stale.length === 0 ? 0 : 1;
  }
  for (const [path, text] of Object.entries(layoutFiles())) writeFileSync(join(root, path), text);
  return 0;
}
